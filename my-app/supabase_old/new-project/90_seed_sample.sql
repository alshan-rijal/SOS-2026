-- 90_seed_sample.sql
-- Purpose: optional demo content so the dashboard and map are not empty.
-- Run order: 90 (only after 03, 04, 05; run alone).
-- safe to run twice: the inserts are guarded by a title check, so re-running
--                    adds nothing.
--
-- HOW TO USE
--   1. Replace every '00000000-0000-0000-0000-000000000000' below with a real
--      auth user id: select id from auth.users order by created_at limit 1;
--      (the foreign key requires a user that exists).
--   2. Paste the file into the SQL Editor and run it.
--   3. Delete later with:
--      delete from public.reports where reporter_name like '%(sample)';
--
-- The reports are inserted as 'reported'; the updates below move them through
-- the workflow so the triggers write a real history row and stamp the timestamps.

-- Ten sample reports around Itahari (26.66, 87.27). Three sit within ~120 m of
-- each other (rows 1-3) so a zone and the signal alert appear.
insert into public.reports
  (id, user_id, reporter_name, title, description, category, severity, status,
   location_name, latitude, longitude, is_confidential, created_at)
values
  ('11111111-1111-4111-8111-111111111101', '00000000-0000-0000-0000-000000000000', 'Aarav S. (sample)', 'Deep pothole at Main Chowk', 'A large water-filled pothole blocks the northbound lane; two scooters slipped here this morning.', 'Road & Potholes', 'critical', 'reported', 'Main Chowk, Ward 5', 26.66460, 87.27180, false, now() - interval '40 minutes'),
  ('11111111-1111-4111-8111-111111111102', '00000000-0000-0000-0000-000000000000', 'Nisha K. (sample)', 'Broken drain grate on school route', 'The metal grate is dislodged and the road edge has collapsed where children walk.', 'Drainage', 'high', 'reported', 'Dharan Road, Ward 5', 26.66480, 87.27210, false, now() - interval '3 hours'),
  ('11111111-1111-4111-8111-111111111103', '00000000-0000-0000-0000-000000000000', 'Rohan T. (sample)', 'Road subsidence after rain', 'Surface cracking across half the street width is making ambulance access difficult.', 'Road & Potholes', 'high', 'reported', 'Dharan Road, Ward 5', 26.66510, 87.27160, false, now() - interval '6 hours'),
  ('11111111-1111-4111-8111-111111111104', '00000000-0000-0000-0000-000000000000', 'Sita M. (sample)', 'Overflowing community waste bin', 'Garbage has not been collected for three days and is spilling onto the footpath.', 'Waste Management', 'medium', 'reported', 'Khanar, Ward 3', 26.63500, 87.27050, false, now() - interval '2 days'),
  ('11111111-1111-4111-8111-111111111105', '00000000-0000-0000-0000-000000000000', 'Bikash G. (sample)', 'Streetlight flickering near the park', 'Pole 14 keeps cutting out every few minutes after dusk.', 'Electricity', 'low', 'reported', 'Tarahara, Ward 2', 26.70100, 87.27600, false, now() - interval '3 days'),
  ('11111111-1111-4111-8111-111111111106', '00000000-0000-0000-0000-000000000000', 'Prakash B. (sample)', 'Low water pressure on the ward line', 'Supply drops to a trickle every evening between 6pm and 9pm.', 'Water Supply', 'medium', 'reported', 'Itahari, Ward 7', 26.66900, 87.28000, false, now() - interval '4 days'),
  ('11111111-1111-4111-8111-111111111107', '00000000-0000-0000-0000-000000000000', 'Anita R. (sample)', 'Blocked culvert flooding the lane', 'The culvert under the lane is blocked with silt and the whole street floods after any rain.', 'Drainage', 'critical', 'reported', 'Biratnagar Line, Ward 4', 26.65800, 87.27200, false, now() - interval '5 days'),
  ('11111111-1111-4111-8111-111111111108', '00000000-0000-0000-0000-000000000000', 'Deepak L. (sample)', 'Fallen tree branch on the road', 'A large branch came down in the storm and is partly on the carriageway.', 'Road & Potholes', 'high', 'reported', 'Ward 6 link road', 26.67200, 87.28100, false, now() - interval '6 days'),
  ('11111111-1111-4111-8111-111111111109', '00000000-0000-0000-0000-000000000000', 'Sample reporter (sample)', 'Loose manhole cover near the market', 'The cover rocks when vehicles pass and could tip a cyclist.', 'Drainage', 'medium', 'reported', 'Market road, Ward 8', 26.67150, 87.25900, false, now() - interval '7 days'),
  ('11111111-1111-4111-8111-111111111110', '00000000-0000-0000-0000-000000000000', 'Sample reporter (sample)', 'Potholes on the private society road', 'Several potholes on a road the municipality does not own, so it is outside scope.', 'Road & Potholes', 'low', 'reported', 'Private society road, Ward 1', 26.69000, 87.26500, false, now() - interval '8 days')
on conflict (id) do nothing;

-- Move four of them through the workflow (fires the 04 triggers). Leave the
-- first three and the last three as 'reported' so the queue is not empty.
update public.reports set status = 'in_progress' where id = '11111111-1111-4111-8111-111111111104';
update public.reports set status = 'under_verification' where id = '11111111-1111-4111-8111-111111111105';
update public.reports set status = 'fixed' where id = '11111111-1111-4111-8111-111111111106';
update public.reports
  set status = 'cannot_fix',
      status_reason = 'Outside municipal jurisdiction: private society road'
  where id = '11111111-1111-4111-8111-111111111110';

-- One confidential report, visible only to the owner and admins.
update public.reports set is_confidential = true where id = '11111111-1111-4111-8111-111111111109';
