-- Without a scale under the cup or a timer, nobody knows the yield or the time: a cup may say so.
alter table public.tastings
  alter column yield_g drop not null,
  alter column time_s drop not null;

comment on column public.tastings.yield_g is 'Coffee in the cup; null: not weighed.';
comment on column public.tastings.time_s is 'How long it ran; null: not timed.';
