-- Staff now sign in with Supabase Auth, which keeps their passwords. A staff
-- account is created on first sign-in without a password hash; only the
-- local-development administrator still has one.
ALTER TABLE staff_users ALTER COLUMN password_hash DROP NOT NULL;
