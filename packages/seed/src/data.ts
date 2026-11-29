/** Curated, hand-written lists for realistic synthetic profiles (no faker-style junk). */

export const CITIES = [
  'San Francisco, CA', 'Oakland, CA', 'Berkeley, CA', 'Palo Alto, CA', 'Mountain View, CA', 'San Jose, CA',
  'Seattle, WA', 'Austin, TX', 'New York, NY', 'Brooklyn, NY', 'Boston, MA', 'Cambridge, MA', 'Chicago, IL',
  'Denver, CO', 'Los Angeles, CA', 'Portland, OR', 'Toronto, Canada', 'Vancouver, Canada', 'London, UK',
  'Berlin, Germany', 'Dublin, Ireland', 'Zurich, Switzerland', 'Tel Aviv, Israel', 'Bangalore, India',
  'Singapore', 'Tokyo, Japan', 'Sydney, Australia', 'Lisbon, Portugal', 'Amsterdam, Netherlands',
  'Paris, France', 'Stockholm, Sweden', 'Waterloo, Canada', 'Pittsburgh, PA', 'Atlanta, GA',
] as const

/** ~80 plausible startup names, written by hand. Email domains use the reserved .example TLD. */
export const STARTUPS = [
  'Northwind Labs', 'Lumen Forge', 'Brightline Health', 'Quarry AI', 'Fernway', 'Parcelpoint', 'Tidewater Robotics',
  'Hollow Pine Games', 'Crestline Bio', 'Saltmarsh Analytics', 'Kitebridge', 'Openfield Ag', 'Copperleaf Pay',
  'Mosaic Grid', 'Blue Heron Systems', 'Driftwood Data', 'Ironbark Security', 'Marigold Learning', 'Sundial Finance',
  'Waypoint Mobility', 'Larkspur Studio', 'Ember Cloud', 'Granite Peak Capital', 'Juniper Atlas', 'Cobalt Harbor',
  'Silverline Logistics', 'Meadowlark Health', 'Northstar Grid', 'Paperkite', 'Redwood Signal', 'Clearwater Labs',
  'Foxglove Bio', 'Halcyon Systems', 'Inkwell', 'Keystone Robotics', 'Lanternfish', 'Moonrise Energy', 'Nimbus Works',
  'Oakmoss', 'Pinecrest Ventures', 'Quillfeather', 'Riverbend AI', 'Sagebrush', 'Thistle & Co', 'Umbra Optics',
  'Valley Forge Hardware', 'Wildflower Commerce', 'Yarrow Labs', 'Zephyr Mobility', 'Alder Street Capital',
  'Bramble Health', 'Cinder Studio', 'Dovetail Data', 'Elmwood Learning', 'Firefly Payments', 'Glasswing Security',
  'Hazel Robotics', 'Ivy Ledger', 'Jetstream Logistics', 'Kestrel Analytics', 'Lodestar Bio', 'Maple & Main',
  'Nightjar Games', 'Orchid Therapeutics', 'Pebble Point', 'Quartzline', 'Rookery Ventures', 'Sparrowhawk AI',
  'Tamarack Energy', 'Upland Foods', 'Vireo Health', 'Willow Robotics', 'Arrowroot', 'Bluebird Insurance',
  'Coralbell', 'Duskwood Media', 'Evergreen Grid', 'Fieldstone Capital', 'Goldfinch', 'Hearthstone Homes',
] as const

/** Real large employers and universities, used only as public places (no invented facts about them). */
export const BIG_EMPLOYERS = ['Google', 'Stripe', 'Microsoft', 'Apple', 'Meta', 'Amazon', 'Netflix', 'Airbnb', 'Salesforce', 'NVIDIA'] as const
export const UNIVERSITIES = ['Stanford', 'MIT', 'UC Berkeley', 'Carnegie Mellon', 'University of Waterloo', 'Harvard', 'Georgia Tech', 'University of Toronto'] as const
export const CLUBS = [
  'Mission Cliffs climbing crew', 'Lake Merritt running club', 'Sunday sci-fi book club', 'Ocean Beach surf crew',
  'Bay Area chess meetup', 'Mile-high cycling club', 'Brooklyn pottery studio', 'Seattle birding group',
  'East Bay board-game night', 'Tahoe ski cabin crew', 'Rose City jazz collective', 'Austin taco & code',
] as const
export const CONFERENCES = ['NeurIPS 2025', 'Google I/O 2025', 'PyCon US 2025', 'SXSW 2025', 'Strange Loop', 'Hack the Bay 2024', 'ICML 2025', 'Web Summit 2025'] as const

export const TECH_TITLES = [
  'Software engineer', 'Senior software engineer', 'Staff engineer', 'Engineering manager', 'Product manager',
  'Senior product designer', 'Data scientist', 'ML engineer', 'Research scientist', 'Founder', 'Co-founder & CEO',
  'Co-founder & CTO', 'Head of growth', 'Developer advocate', 'Security engineer', 'Site reliability engineer',
  'Technical recruiter', 'Product marketing lead', 'Solutions architect', 'Chief of staff',
] as const
export const VC_TITLES = ['Partner', 'Principal', 'Associate', 'Venture partner', 'Angel investor'] as const
export const ACADEMIC_TITLES = ['Professor', 'Associate professor', 'Postdoctoral researcher', 'PhD student', 'Lecturer'] as const
export const OTHER_TITLES = [
  'Pediatric nurse', 'High-school teacher', 'Architect', 'Chef', 'Physical therapist', 'Attorney', 'Veterinarian',
  'Graphic designer', 'Journalist', 'Urban planner', 'Pharmacist', 'Photographer', 'Accountant', 'Electrician',
  'Small-business owner', 'Musician', 'Librarian', 'Dentist', 'Firefighter', 'Real-estate agent',
] as const

export const INTERESTS = [
  'sailing', 'climbing', 'trail running', 'sci-fi', 'jazz', 'chess', 'baking', 'cycling', 'film photography', 'hiking',
  'gardening', 'board games', 'surfing', 'yoga', 'piano', 'birding', 'pottery', 'Formula 1', 'specialty coffee',
  'poetry', 'woodworking', 'scuba diving', 'mechanical keyboards', 'stand-up comedy', 'skiing', 'vinyl records',
  'open source', 'astronomy', 'cooking', 'tennis', 'urban sketching', 'kayaking', 'robotics', 'history podcasts',
] as const

export const FACTS = [
  'Has visited 41 countries and kept a journal in each one',
  'Ran the Boston Marathon twice',
  'Builds mechanical keyboards from scratch',
  'Speaks four languages, badly in one of them',
  'Once worked as a park ranger in Yosemite',
  'Taught themselves to code on a library computer',
  'Hiked the entire Pacific Crest Trail',
  'Has a sourdough starter older than their first job',
  'Played cello in a touring youth orchestra',
  'Restores vintage motorcycles',
  'Was an extra in a Pixar voice session',
  'Holds a pilot license for gliders',
  'Grew up on a sheep farm',
  'Won a regional spelling bee with the word "syzygy"',
  'Has read every Hugo Award winner since 1980',
  'Volunteers as a crisis-line counselor',
  'Built a weather station that tweets the fog',
  'Can solve a Rubik’s cube in under a minute',
  'Spent a winter at a research station in Antarctica',
  'Collects antique maps of cities that no longer exist',
  'Bikes to work every day of the year',
  'Started a free coding club at their old high school',
  'Brews their own kombucha (it’s good, actually)',
  'Once cooked dinner for 200 people at a wedding',
] as const
