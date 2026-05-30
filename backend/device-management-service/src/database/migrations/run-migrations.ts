import { Pool } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://sidap:password123@localhost:5432/sidap',
});

async function runMigrations() {
  console.log('🔄 Running database migrations...');
  
  try {
    // Read the schema.sql file
    const schemaPath = path.join(__dirname, '../schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    
    // Execute the schema
    await pool.query(schemaSql);
    
    console.log('✅ Migrations completed successfully!');
    console.log('   - devices table created');
    console.log('   - firmware_updates table created');
    console.log('   - device_events table created');
    console.log('   - Indexes and triggers created');
    
  } catch (error: any) {
    console.error('❌ Migration failed:', error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runMigrations();
