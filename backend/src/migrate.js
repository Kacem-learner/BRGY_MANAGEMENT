import {pool} from './db.js';

// Idempotent schema upgrade for the resident account feature.
// Runs on every server start; each step is skipped when already applied.
async function hasColumn(table, column) {
  const [r] = await pool.execute(
    'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?',
    [table, column]
  );
  return r.length > 0;
}

async function hasConstraint(table, name) {
  const [r] = await pool.execute(
    'SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND CONSTRAINT_NAME=?',
    [table, name]
  );
  return r.length > 0;
}

export async function migrate() {
  // users: new "resident" role, link to the resident record, forced password change
  await pool.query("ALTER TABLE users MODIFY role ENUM('chairman','secretary','resident') NOT NULL");

  if (!(await hasColumn('users', 'must_change_password'))) {
    await pool.query('ALTER TABLE users ADD COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0');
  }
  if (!(await hasColumn('users', 'resident_id'))) {
    await pool.query('ALTER TABLE users ADD COLUMN resident_id INT UNSIGNED NULL');
  }
  if (!(await hasConstraint('users', 'uq_users_resident'))) {
    await pool.query('ALTER TABLE users ADD CONSTRAINT uq_users_resident UNIQUE (resident_id)');
  }
  if (!(await hasConstraint('users', 'fk_users_resident'))) {
    await pool.query('ALTER TABLE users ADD CONSTRAINT fk_users_resident FOREIGN KEY (resident_id) REFERENCES residents(id) ON DELETE CASCADE');
  }

  // certificate_requests: owner link, purpose, extra status
  await pool.query("ALTER TABLE certificate_requests MODIFY status ENUM('Pending','Approved','Ready for Release','Released','Rejected') NOT NULL DEFAULT 'Pending'");
  if (!(await hasColumn('certificate_requests', 'resident_id'))) {
    await pool.query('ALTER TABLE certificate_requests ADD COLUMN resident_id INT UNSIGNED NULL');
  }
  if (!(await hasColumn('certificate_requests', 'purpose'))) {
    await pool.query('ALTER TABLE certificate_requests ADD COLUMN purpose VARCHAR(255) NULL');
  }
  if (!(await hasConstraint('certificate_requests', 'fk_request_resident'))) {
    await pool.query('ALTER TABLE certificate_requests ADD CONSTRAINT fk_request_resident FOREIGN KEY (resident_id) REFERENCES residents(id) ON DELETE SET NULL');
  }
}
