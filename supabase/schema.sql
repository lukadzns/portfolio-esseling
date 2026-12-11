-- ============================================================
-- esseling. — database, rechten en opslag
-- Draai dit één keer in Supabase: SQL Editor > New query > Run.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- Teksten ----------
create table if not exists public.site_text (
  key         text primary key,
  value       text not null default '',
  section     text not null default 'Algemeen',
  label       text not null default '',
  multiline   boolean not null default false,
  sort        int not null default 0,
  updated_at  timestamptz not null default now()
);

-- ---------- Projecten ----------
create table if not exists public.projects (
  id          uuid primary key default gen_random_uuid(),
  position    int not null default 100,
  badge       text not null default 'Branding',
  title       text not null,
  description text not null default '',
  layout      text not null default 'row-3',
  images      jsonb not null default '[]'::jsonb,
  logos       jsonb not null default '[]'::jsonb,
  published   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists projects_position_idx on public.projects (position);

-- ---------- Beveiliging ----------
alter table public.site_text enable row level security;
alter table public.projects enable row level security;

-- Alleen dit ene account (de beheerder) mag iets wijzigen. Zelfs als iemand
-- een eigen account aanmaakt, kan die niets aanpassen.
-- Maak je later een ander account, vervang dan dit id.
create or replace function public.is_admin() returns boolean
language sql stable as $$
  select auth.uid() = '904c3063-f67d-42ac-85c7-ed9e2b69540d'::uuid
$$;

-- Iedereen mag de teksten lezen (de site is openbaar).
drop policy if exists site_text_read on public.site_text;
create policy site_text_read on public.site_text
  for select using (true);

-- Alleen de beheerder (ingelogd) mag teksten wijzigen.
drop policy if exists site_text_write on public.site_text;
create policy site_text_write on public.site_text
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Bezoekers zien alleen gepubliceerde projecten.
drop policy if exists projects_read on public.projects;
create policy projects_read on public.projects
  for select using (published = true);

-- De beheerder ziet alles, ook wat nog niet gepubliceerd is.
drop policy if exists projects_read_admin on public.projects;
create policy projects_read_admin on public.projects
  for select to authenticated using (public.is_admin());

drop policy if exists projects_write on public.projects;
create policy projects_write on public.projects
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- Opslag voor foto's ----------
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do nothing;

drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects
  for select using (bucket_id = 'media');

drop policy if exists media_insert on storage.objects;
create policy media_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'media' and public.is_admin());

drop policy if exists media_update on storage.objects;
create policy media_update on storage.objects
  for update to authenticated using (bucket_id = 'media' and public.is_admin())
  with check (bucket_id = 'media' and public.is_admin());

drop policy if exists media_delete on storage.objects;
create policy media_delete on storage.objects
  for delete to authenticated using (bucket_id = 'media' and public.is_admin());

-- ============================================================
-- Teksten die nu op de site staan
-- ============================================================
insert into public.site_text (key, value, section, label, multiline, sort) values
  ('service.kicker', 'Wat ik maak', 'Werkgebieden', 'Klein label', false, 10),
  ('service.title', 'Waar ik aan werk', 'Werkgebieden', 'Kop', false, 20),
  ('service.lead1', 'Tijdens mijn opleiding doe ik nieuwe kennis en ervaringen op en werk ik aan het ontwikkelen van mijn vaardigheden en kwaliteiten. In dit portfolio verzamel ik verschillende opdrachten, leerervaringen en reflecties die laten zien wat ik heb geleerd en hoe ik mezelf verder ontwikkel.', 'Werkgebieden', 'Alinea 1', true, 30),
  ('service.lead2', 'Ik vind het belangrijk om stil te staan bij mijn groei, mijn sterke punten en de punten waarin ik mezelf nog kan verbeteren. Op deze manier krijg ik een goed beeld van mijn ontwikkeling en kan ik laten zien welke stappen ik zet richting mijn toekomstige beroep.', 'Werkgebieden', 'Alinea 2', true, 40),

  ('service.1.title', '1. Branding', 'Werkgebieden', 'Blok 1 — titel', false, 50),
  ('service.1.items', 'Logo en beeldmerk
Kleurgebruik en typografie
Visuele richtlijnen
Toepassing in druk en online', 'Werkgebieden', 'Blok 1 — punten (één per regel)', true, 60),
  ('service.2.title', '2. Drukwerk', 'Werkgebieden', 'Blok 2 — titel', false, 70),
  ('service.2.items', 'Posters en posterseries
Boekcovers en omslagen
Flyers, stickers en kaarten
Uithangborden en signing', 'Werkgebieden', 'Blok 2 — punten (één per regel)', true, 80),
  ('service.3.title', '3. Beeld', 'Werkgebieden', 'Blok 3 — titel', false, 90),
  ('service.3.items', 'Double exposure
Fotobewerking en retouche
Kleur en contrast
Compositie en maskers', 'Werkgebieden', 'Blok 3 — punten (één per regel)', true, 100),
  ('service.4.title', '4. Digitaal', 'Werkgebieden', 'Blok 4 — titel', false, 110),
  ('service.4.items', 'Social media posts
Een reeks posts
Formaten voor elk kanaal
Beeld en tekst combineren', 'Werkgebieden', 'Blok 4 — punten (één per regel)', true, 120),

  ('about.kicker', 'Over mij', 'Over mij', 'Klein label', false, 130),
  ('about.title', 'Over mij', 'Over mij', 'Kop', false, 140),
  ('about.lead1', 'Ik ben Luka Esseling, mediavormgever in opleiding. Ik werk het liefst aan ontwerpen waar de stijl niet alleen mooi is, maar ook ergens voor staat.', 'Over mij', 'Alinea 1', true, 150),
  ('about.lead2', 'Mijn kracht zit in huisstijl en visuele keuzes. Ik heb gevoel voor compositie en neem de tijd om een ontwerp goed uit te werken. Ik blijf net zo lang doorwerken tot alles klopt.', 'Over mij', 'Alinea 2', true, 160),
  ('about.btn1', 'Mijn werk', 'Over mij', 'Knop 1', false, 170),
  ('about.btn2', 'CV (PDF)', 'Over mij', 'Knop 2', false, 180),

  ('work.kicker', 'Werk', 'Werk', 'Klein label', false, 190),
  ('work.title', 'Uitgelicht werk', 'Werk', 'Kop', false, 200),
  ('work.lead', 'Een selectie uit mijn opdrachten. Van huisstijl tot poster en beeldbewerking.', 'Werk', 'Intro', true, 210),
  ('work.btn', 'Stuur een bericht', 'Werk', 'Knop onder de projecten', false, 220),

  ('contact.kicker', 'Contact', 'Contact', 'Klein label', false, 230),
  ('contact.title', 'Laten we kennismaken', 'Contact', 'Kop', false, 240),
  ('contact.lead', 'Ik zoek een stageplek als grafisch vormgever. Heb je ruimte in je team, of wil je eerst mijn werk zien? Mail me gerust.', 'Contact', 'Intro', true, 250),
  ('contact.emaillabel', 'Email', 'Contact', 'Label bij e-mail', false, 260),
  ('contact.cvlabel', 'CV', 'Contact', 'Label bij cv', false, 270),
  ('contact.cvvalue', 'Download cv', 'Contact', 'Tekst bij cv', false, 280),
  ('contact.linkedinlabel', 'LinkedIn', 'Contact', 'Label bij LinkedIn', false, 290),
  ('contact.linkedinvalue', 'in/lukaesseling', 'Contact', 'Tekst bij LinkedIn', false, 300),

  ('site.email', 'lukaesseling@gmail.com', 'Contactgegevens', 'E-mailadres', false, 310),
  ('site.linkedin', 'https://www.linkedin.com/in/lukaesseling/', 'Contactgegevens', 'LinkedIn-link', false, 320),
  ('site.cv', 'cv.pdf', 'Contactgegevens', 'Link naar je cv', false, 330),

  ('footer.copy', '© Copyright 2026. Alle rechten voorbehouden.', 'Footer', 'Copyrightregel', false, 340)
on conflict (key) do nothing;

-- ============================================================
-- Projecten die nu op de site staan
-- ============================================================
do $$
begin
  if not exists (select 1 from public.projects) then
    insert into public.projects (position, badge, title, description, layout, images, logos) values
    (10, 'Branding', 'VinylVibes',
     'Branding voor een platenzaak in Tilburg: logo, openingsposter, social posts en een uithangbord in warme, nostalgische kleuren.',
     'row-1',
     '[{"url":"images/work/card-vinyl.jpg","alt":"Uithangbord van VinylVibes"},
       {"url":"images/work/vinyl/social-1.webp","alt":"Instagram post: behind the scenes bij VinylVibes"},
       {"url":"images/work/vinyl/social-2.webp","alt":"Instagram post: VinylVibes opent binnenkort"},
       {"url":"images/work/vinyl/poster.webp","alt":"Openingsposter van VinylVibes"}]'::jsonb,
     '[{"url":"images/work/vinyl/logo-burgundy.jpg","alt":"VinylVibes logo op bordeauxrood"},
       {"url":"images/work/vinyl/logo-cream.jpg","alt":"VinylVibes logo op crème"},
       {"url":"images/work/vinyl/logo-green.jpg","alt":"VinylVibes logo op groen"}]'::jsonb),

    (20, 'Drukwerk', 'Femicide',
     'Drie posters over femicide, met harde koppen en veel contrast. Rood, paars en zwart-wit, elk met een eigen toon.',
     'row-3',
     '[{"url":"images/work/new/femicide-1.jpg","alt":"Poster HANDS OFF MY BODY met rode lijnen"},
       {"url":"images/work/new/femicide-2.jpg","alt":"Paarse poster SILENCE KILLS met silhouet"},
       {"url":"images/work/new/femicide-3.jpg","alt":"Poster STOP FEMICIDE met zwart-wit foto"}]'::jsonb,
     '[]'::jsonb),

    (30, 'Drukwerk', 'Stadsposters',
     'New York, Athene en Parijs in beeld en typografie. Pixel- en halftone-filters maken de foto''s grafisch.',
     'row-1',
     '[{"url":"images/work/card-cities.jpg","alt":"Stadsposters van New York, Athene en Parijs"}]'::jsonb,
     '[]'::jsonb),

    (40, 'Beeld', 'Double Exposure',
     'Drie zwart-wit portretten waarin een persoon en een omgeving tegelijk zichtbaar zijn.',
     'row-3',
     '[{"url":"images/work/new/double-1.jpg","alt":"Double exposure portret van een vrouw met bomen"},
       {"url":"images/work/new/double-2.jpg","alt":"Double exposure portret van een man met rotslandschap"},
       {"url":"images/work/new/double-3.jpg","alt":"Double exposure portret van een man met een stad"}]'::jsonb,
     '[]'::jsonb),

    (50, 'Branding', 'Ladybird Skatepark',
     'Branding voor een skatepark: logo, poster, flyer en sticker. Grafisch, speels en meteen herkenbaar.',
     'row-1',
     '[{"url":"images/work/new/ladybird-cover.jpg","alt":"Skateboarders voor het Ladybird Skatepark"},
       {"url":"images/work/new/ladybird-1.jpg","alt":"Poster van Ladybird Skatepark"},
       {"url":"images/work/new/ladybird-2.jpg","alt":"Flyer voor de muziekavond van Ladybird Skatepark"},
       {"url":"images/work/new/ladybird-3.webp","alt":"Sticker met vleugels van Ladybird Skatepark"}]'::jsonb,
     '[]'::jsonb),

    (60, 'Beeld', 'GlassEffect',
     'Twee parfumvisuals waarbij glas, licht en kleur centraal staan. Gemaakt met fotobewerking en compositie.',
     'row-2',
     '[{"url":"images/work/new/glass-1.jpg","alt":"Parfumfles Jean Paul Gaultier met karamel en glaseffect"},
       {"url":"images/work/new/glass-2.jpg","alt":"Parfumfles in warm licht met bloemen"}]'::jsonb,
     '[]'::jsonb);
  end if;
end $$;
