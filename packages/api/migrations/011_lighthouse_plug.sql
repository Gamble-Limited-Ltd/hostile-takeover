-- The Lighthouse plug: when a ban or mute was set and the mute's reason.
-- Additive and nullable; only the plug writes them (the game's own checks use the *_until columns).
ALTER TABLE users ADD COLUMN IF NOT EXISTS banned_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS chat_muted_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS chat_mute_reason text;
