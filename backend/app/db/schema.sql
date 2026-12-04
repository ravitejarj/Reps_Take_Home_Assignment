-- Step 1.2: relational backbone. Reset-and-load (dev): the loader re-runs this file.
--
-- Tenant safety is enforced by the database itself: every child row carries company_id and
-- uses a COMPOSITE foreign key (id, company_id), so a row can never reference a parent that
-- belongs to a different company. A cross-company assignment is physically impossible here.

DROP TABLE IF EXISTS rejected_rows, feedback, submissions, play_assignments, reps, assets, plays, users, companies CASCADE;

CREATE TABLE companies (
    id          text PRIMARY KEY,
    name        text NOT NULL,
    description text
);

CREATE TABLE users (
    id           text PRIMARY KEY,
    username     text NOT NULL UNIQUE,
    display_name text NOT NULL,
    role         text,
    segment      text,
    created_at   timestamptz,
    is_active    boolean NOT NULL,
    company_id   text NOT NULL REFERENCES companies(id),
    UNIQUE (id, company_id)
);

CREATE TABLE plays (
    id          text PRIMARY KEY,
    company_id  text NOT NULL REFERENCES companies(id),
    title       text NOT NULL,
    description text,
    created_at  timestamptz,
    is_active   boolean NOT NULL,
    UNIQUE (id, company_id)
);

CREATE TABLE assets (
    id         text PRIMARY KEY,
    type       text NOT NULL CHECK (type IN ('pdf', 'video', 'audio', 'text', 'image')),
    file_name  text NOT NULL,
    created_at timestamptz,
    company_id text NOT NULL REFERENCES companies(id),
    UNIQUE (id, company_id)
);

CREATE TABLE reps (
    id           text PRIMARY KEY,
    prompt_text  text,
    prompt_title text,
    prompt_type  text NOT NULL CHECK (prompt_type IN ('watch', 'practice')),
    play_id      text NOT NULL,
    company_id   text NOT NULL,
    asset_id     text,
    created_at   timestamptz,
    FOREIGN KEY (play_id, company_id)  REFERENCES plays (id, company_id),
    FOREIGN KEY (asset_id, company_id) REFERENCES assets (id, company_id),  -- skipped when asset_id is NULL
    UNIQUE (id, company_id)
);

-- company_id is derived from the play and must equal the user's company (composite FKs).
CREATE TABLE play_assignments (
    id            text PRIMARY KEY,
    user_id       text NOT NULL,
    play_id       text NOT NULL,
    company_id    text NOT NULL,
    assigned_date timestamptz,
    status        text NOT NULL CHECK (status IN ('assigned', 'in_progress', 'completed')),
    completed_at  timestamptz,
    FOREIGN KEY (user_id, company_id) REFERENCES users (id, company_id),
    FOREIGN KEY (play_id, company_id) REFERENCES plays (id, company_id),
    UNIQUE (user_id, play_id)
);

CREATE TABLE submissions (
    id              text PRIMARY KEY,
    user_id         text NOT NULL,
    rep_id          text NOT NULL,
    submitted_at    timestamptz,
    submission_type text NOT NULL CHECK (submission_type IN ('video', 'audio', 'text')),
    asset_id        text NOT NULL,
    company_id      text NOT NULL,
    FOREIGN KEY (user_id, company_id)  REFERENCES users (id, company_id),
    FOREIGN KEY (rep_id, company_id)   REFERENCES reps (id, company_id),
    FOREIGN KEY (asset_id, company_id) REFERENCES assets (id, company_id),
    UNIQUE (id, company_id)
);

CREATE TABLE feedback (
    id            text PRIMARY KEY,
    submission_id text NOT NULL,
    company_id    text NOT NULL,
    score         integer,
    text          text,
    created_at    timestamptz,
    FOREIGN KEY (submission_id, company_id) REFERENCES submissions (id, company_id)
);

-- Quarantine: rows that failed validation. Kept with the reason, never searchable.
CREATE TABLE rejected_rows (
    id           serial PRIMARY KEY,
    source_table text NOT NULL,
    row_id       text,
    reason       text NOT NULL,
    category     text NOT NULL,      -- missing_reference | cross_tenant | duplicate
    raw          jsonb NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ON play_assignments (user_id);
CREATE INDEX ON reps (play_id);
CREATE INDEX ON submissions (user_id);
