require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);

async function testConnection() {
  console.log('Testing Supabase Connection...');
  const { data, error } = await supabase.from('businesses').select('*').limit(1);
  if (error) {
    console.error('Supabase Error:', error);
  } else {
    console.log('Supabase Data:', data);
    console.log('Database seems to be set up correctly!');
  }
}

testConnection();
