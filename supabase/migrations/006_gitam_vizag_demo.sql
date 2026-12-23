-- ============================================================================
-- Valorant Auction — 006 GITAM Vizag demo defaults
-- Moves the untouched starter auction to the GITAM Vizag / Esports Club VSP
-- event defaults. Custom admin-console edits are left alone.
-- ============================================================================

-- Bring known starter/sample CSV colleges under GITAM Vizag.
update public.players
set
  bio = replace(bio, college, 'GITAM Vizag'),
  college = 'GITAM Vizag',
  updated_at = now()
where college in (
  'IIT Delhi', 'BITS Pilani', 'VIT Vellore', 'NIT Trichy', 'SRM KTR', 'IIT Bombay', 'Manipal MIT',
  'DTU Delhi', 'IIIT Hyderabad', 'COEP Pune', 'NIT Surathkal', 'Thapar Patiala', 'Jadavpur University',
  'Ashoka University', 'RVCE Bengaluru', 'IIEST Shibpur', 'LPU Punjab', 'VNIT Nagpur', 'Jamia Millia',
  'IIT Kharagpur', 'NIT Calicut', 'IIT Roorkee', 'NIT Rourkela', 'IIIT Delhi', 'MIT WPU', 'MNIT Jaipur',
  'PEC Chandigarh', 'VJTI Mumbai', 'NSUT Delhi', 'PSG Tech', 'IIIT Bangalore', 'Christ University',
  'BITS Goa', 'DAIICT Gandhinagar', 'IIT Kanpur', 'Symbiosis Pune', 'Aligarh Muslim University',
  'IIT Guwahati', 'IIIT Allahabad', 'Chandigarh University', 'NIT Warangal', 'AMU Aligarh', 'IIT BHU',
  'SRM Chennai', 'NMIMS Mumbai', 'IIIT Gwalior', 'NIT Kurukshetra', 'IIT Madras', 'IIIT Pune',
  'Graphic Era Dehradun', 'IIT Mandi'
);

update public.leaders
set
  college = 'GITAM Vizag',
  updated_at = now()
where college in (
  'IIT Delhi', 'BITS Pilani', 'VIT Vellore', 'NIT Trichy', 'SRM KTR', 'IIT Bombay', 'Manipal MIT',
  'DTU Delhi', 'IIIT Hyderabad', 'COEP Pune', 'NIT Surathkal', 'Thapar Patiala', 'Jadavpur University',
  'Ashoka University', 'RVCE Bengaluru', 'IIEST Shibpur', 'LPU Punjab', 'VNIT Nagpur', 'Jamia Millia',
  'IIT Kharagpur', 'NIT Calicut', 'IIT Roorkee', 'NIT Rourkela', 'IIIT Delhi', 'MIT WPU', 'MNIT Jaipur',
  'PEC Chandigarh', 'VJTI Mumbai', 'NSUT Delhi', 'PSG Tech', 'IIIT Bangalore', 'Christ University',
  'BITS Goa', 'DAIICT Gandhinagar', 'IIT Kanpur', 'Symbiosis Pune', 'Aligarh Muslim University',
  'IIT Guwahati', 'IIIT Allahabad', 'Chandigarh University', 'NIT Warangal', 'AMU Aligarh', 'IIT BHU',
  'SRM Chennai', 'NMIMS Mumbai', 'IIIT Gwalior', 'NIT Kurukshetra', 'IIT Madras', 'IIIT Pune',
  'Graphic Era Dehradun', 'IIT Mandi'
);

update public.auctions
set
  name = 'GITAM Vizag Valorant Auction',
  subtitle = 'GITAM Vizag · Hosted by Esports Club VSP',
  description = 'Sixty GITAM Vizag VALORANT players are up for grabs. Eight campus teams want them. Hosted by Esports Club VSP at KRC.',
  hero_line_one = 'Sixty GITAM players.',
  hero_line_two = 'Eight campus teams.',
  hero_line_three = 'Who gets who?',
  venue = 'KRC, GITAM Vizag',
  updated_at = now()
where name = 'Valorant Auction League'
  and venue = 'National Esports Arena · Bengaluru';
