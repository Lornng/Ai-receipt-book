-- Step 1: Drop old tables (CASCADE removes all related policies/triggers)
DROP TABLE IF EXISTS entries CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS businesses CASCADE;
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();

-- Step 2: Create receipt_books table (folders)
CREATE TABLE receipt_books (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES auth.users NOT NULL,
  name text NOT NULL DEFAULT 'My Receipts',
  description text,
  created_at timestamptz DEFAULT now() NOT NULL
);

-- Step 3: Create receipts table (individual receipts)
CREATE TABLE receipts (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  book_id uuid REFERENCES receipt_books(id) ON DELETE CASCADE NOT NULL,
  user_id uuid REFERENCES auth.users NOT NULL,
  title text,                         -- user-editable name for this receipt
  vendor text,                         -- from AI or manual
  date date NOT NULL DEFAULT CURRENT_DATE,
  amount numeric(12, 2) NOT NULL DEFAULT 0,
  category text,                       -- free-text category, user editable
  notes text,
  gst_flag boolean DEFAULT false,
  image_url text,                      -- public storage URL
  ai_raw jsonb,                        -- raw AI extraction result
  created_at timestamptz DEFAULT now() NOT NULL
);

-- Step 4: Enable RLS
ALTER TABLE receipt_books ENABLE ROW LEVEL SECURITY;
ALTER TABLE receipts ENABLE ROW LEVEL SECURITY;

-- Step 5: RLS Policies
CREATE POLICY "Users own their receipt books"
  ON receipt_books FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users own their receipts"
  ON receipts FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
