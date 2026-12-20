-- A private keepsake does not grant permission to publish an older letter.
ALTER TABLE messages ADD COLUMN personal_poster INTEGER NOT NULL DEFAULT 0 CHECK (personal_poster IN (0,1));
