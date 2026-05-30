import { Pool } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

async function runMigrations() {
  try {
    console.log('🔧 Starting database migrations...\n');

    // Read the schema.sql file
    const schemaPath = path.join(__dirname, '..', 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf-8');

    console.log('📝 Executing schema.sql...');
    
    // Execute the schema
    await pool.query(schema);

    console.log('✅ Schema created successfully!\n');

    // Insert default roles
    console.log('📝 Creating default roles...');
    await pool.query(`
      INSERT INTO roles (name, description) VALUES
        ('admin', 'Administrator with full access'),
        ('user', 'Regular user'),
        ('device', 'IoT device role'),
        ('analyst', 'Data analyst role')
      ON CONFLICT (name) DO NOTHING;
    `);
    console.log('✅ Default roles created!\n');

    // Insert default permissions
    console.log('📝 Creating default permissions...');
    await pool.query(`
      INSERT INTO permissions (name, resource, action, description) VALUES
        ('read:users', 'users', 'read', 'Read user information'),
        ('write:users', 'users', 'write', 'Create and update users'),
        ('delete:users', 'users', 'delete', 'Delete users'),
        ('manage:roles', 'roles', 'manage', 'Manage user roles'),
        ('read:data', 'data', 'read', 'Read sensor data'),
        ('write:data', 'data', 'write', 'Write sensor data'),
        ('manage:devices', 'devices', 'manage', 'Manage IoT devices'),
        ('read:analytics', 'analytics', 'read', 'View analytics')
      ON CONFLICT (name) DO NOTHING;
    `);
    console.log('✅ Default permissions created!\n');

    // Assign permissions to roles
    console.log('📝 Assigning permissions to roles...');
    
    // Admin gets all permissions
    await pool.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM roles r, permissions p
      WHERE r.name = 'admin'
      ON CONFLICT DO NOTHING;
    `);

    // User gets read permissions
    await pool.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM roles r, permissions p
      WHERE r.name = 'user' AND p.action IN ('read')
      ON CONFLICT DO NOTHING;
    `);

    // Device can write data
    await pool.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM roles r, permissions p
      WHERE r.name = 'device' AND p.name IN ('write:data', 'read:data')
      ON CONFLICT DO NOTHING;
    `);

    // Analyst can read everything
    await pool.query(`
      INSERT INTO role_permissions (role_id, permission_id)
      SELECT r.id, p.id
      FROM roles r, permissions p
      WHERE r.name = 'analyst' AND p.action = 'read'
      ON CONFLICT DO NOTHING;
    `);

    console.log('✅ Permissions assigned to roles!\n');

    console.log('🎉 Migration complete!\n');
    console.log('📊 Summary:');
    console.log('   - Tables created from schema.sql');
    console.log('   - 4 default roles created (admin, user, device, analyst)');
    console.log('   - 8 default permissions created');
    console.log('   - Permissions assigned to roles');
    console.log('\n✅ Database ready for use!\n');

  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

// Run migrations
runMigrations();
