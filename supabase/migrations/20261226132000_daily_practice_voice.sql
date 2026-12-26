-- Accept voice dictation separately from typed production and recognition.
-- Existing answers, constraints on outcomes, RLS/grants and review history are unchanged.
begin;
alter table public.daily_practice_attempts
  drop constraint if exists daily_practice_attempts_response_mode_check;
alter table public.daily_practice_attempts
  add constraint daily_practice_attempts_response_mode_check
  check (response_mode in ('written','quick','voice'));
commit;
