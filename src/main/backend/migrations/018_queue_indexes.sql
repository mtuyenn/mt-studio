CREATE INDEX job_status_admission ON jobs(status,draft_id);
CREATE INDEX draft_queue_created ON drafts(created,id);
