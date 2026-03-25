const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY;

if (!supabaseUrl) console.error('⚠️ SUPABASE_URL is missing!');
if (!supabaseKey) console.error('⚠️ SUPABASE_ANON_KEY is missing!');

// Build an auth-aware Supabase client — properly passes token for RLS
const getClient = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Unauthorized');
  }
  const token = authHeader.split(' ')[1];
  const client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  client._token = token;
  return client;
};

const getUser = async (supabase) => {
  const { data: { user }, error } = await supabase.auth.getUser(supabase._token);
  if (error || !user) throw new Error('Unauthorized');
  return user;
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    ok.includes(file.mimetype) ? cb(null, true) : cb(new Error('Invalid file type. Use JPG, PNG, WEBP, or PDF.'));
  }
});

// ─── Health ───────────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// ─── Receipt Books ────────────────────────────────────────────────────────────

// GET /api/books — list all books for current user
app.get('/api/books', async (req, res) => {
  try {
    const supabase = getClient(req);
    await getUser(supabase);
    const { data, error } = await supabase
      .from('receipt_books')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ books: data });
  } catch (e) {
    res.status(e.message === 'Unauthorized' ? 401 : 500).json({ error: e.message });
  }
});

// POST /api/books — create a new receipt book
app.post('/api/books', async (req, res) => {
  try {
    const supabase = getClient(req);
    const user = await getUser(supabase);
    const { name, description } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });
    const { data, error } = await supabase
      .from('receipt_books')
      .insert({ user_id: user.id, name, description })
      .select()
      .single();
    if (error) throw error;
    res.status(201).json({ book: data });
  } catch (e) {
    res.status(e.message === 'Unauthorized' ? 401 : 500).json({ error: e.message });
  }
});

// ─── Receipts ─────────────────────────────────────────────────────────────────

// GET /api/books/:bookId/receipts — list receipts in a book
app.get('/api/books/:bookId/receipts', async (req, res) => {
  try {
    const supabase = getClient(req);
    await getUser(supabase);
    const { data, error } = await supabase
      .from('receipts')
      .select('*')
      .eq('book_id', req.params.bookId)
      .order('date', { ascending: false });
    if (error) throw error;
    res.json({ receipts: data });
  } catch (e) {
    res.status(e.message === 'Unauthorized' ? 401 : 500).json({ error: e.message });
  }
});

// POST /api/books/:bookId/upload — upload image + AI extract + save draft receipt
app.post('/api/books/:bookId/upload', upload.single('file'), async (req, res) => {
  try {
    const supabase = getClient(req);
    const user = await getUser(supabase);
    const { bookId } = req.params;
    const file = req.file;

    if (!file) return res.status(400).json({ error: 'No file provided' });

    // Verify the book belongs to the user
    const { data: book, error: bookErr } = await supabase
      .from('receipt_books')
      .select('id')
      .eq('id', bookId)
      .single();
    if (bookErr || !book) return res.status(403).json({ error: 'Receipt book not found or not yours' });

    // Upload image to Supabase Storage
    const ext = file.originalname.split('.').pop();
    const fileName = `${user.id}/${bookId}/${Date.now()}.${ext}`;
    const { error: uploadErr } = await supabase.storage
      .from('receipts')
      .upload(fileName, file.buffer, { contentType: file.mimetype });
    if (uploadErr) throw uploadErr;

    const { data: { publicUrl } } = supabase.storage.from('receipts').getPublicUrl(fileName);

    // Call Python AI service for extraction
    let aiData = { vendor: null, date: null, amount: 0, category_keyword: null, gst_rrm_flag: false };
    try {
      const pythonUrl = process.env.PYTHON_SERVICE_URL || 'http://localhost:8000';
      const aiRes = await fetch(`${pythonUrl}/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_url: publicUrl })
      });
      if (aiRes.ok) aiData = await aiRes.json();
    } catch (aiErr) {
      console.warn('AI service unavailable, using empty defaults:', aiErr.message);
    }

    // Save receipt (as a draft — user can still edit everything)
    const { data: receipt, error: insertErr } = await supabase
      .from('receipts')
      .insert({
        book_id: bookId,
        user_id: user.id,
        title: aiData.vendor || 'New Receipt',
        vendor: aiData.vendor || null,
        date: aiData.date || new Date().toISOString().split('T')[0],
        amount: aiData.amount || 0,
        category: aiData.category_keyword || null,
        gst_flag: aiData.gst_rrm_flag || false,
        image_url: publicUrl,
        ai_raw: aiData,
        notes: null
      })
      .select()
      .single();
    if (insertErr) throw insertErr;

    res.status(201).json({ receipt });
  } catch (e) {
    console.error('Upload error:', e);
    res.status(e.message === 'Unauthorized' ? 401 : 500).json({ error: e.message });
  }
});

// PATCH /api/receipts/:id — edit any field of a receipt
app.patch('/api/receipts/:id', async (req, res) => {
  try {
    const supabase = getClient(req);
    await getUser(supabase);
    const allowed = ['title', 'vendor', 'date', 'amount', 'category', 'notes', 'gst_flag'];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    const { data, error } = await supabase
      .from('receipts')
      .update(updates)
      .eq('id', req.params.id)
      .select()
      .single();
    if (error) throw error;
    res.json({ receipt: data });
  } catch (e) {
    res.status(e.message === 'Unauthorized' ? 401 : 500).json({ error: e.message });
  }
});

// DELETE /api/receipts/:id
app.delete('/api/receipts/:id', async (req, res) => {
  try {
    const supabase = getClient(req);
    await getUser(supabase);
    const { error } = await supabase.from('receipts').delete().eq('id', req.params.id);
    if (error) throw error;
    res.json({ success: true });
  } catch (e) {
    res.status(e.message === 'Unauthorized' ? 401 : 500).json({ error: e.message });
  }
});

// Global error handler for multer
app.use((err, req, res, next) => {
  if (err) return res.status(400).json({ error: err.message });
  next();
});

app.listen(port, () => console.log(`LedgerSnap backend on port ${port}`));
