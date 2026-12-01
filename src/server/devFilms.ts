// Demo release pool for local mode.
// Dates and credits compiled from Wikipedia (CC BY-SA 4.0) as of 2026-12-01. Projections are illustrative, not forecasts.
/** Demo-only tier that drives the simulated review scores; it is not a game rule. */
export type Tier = 'Blockbuster' | 'Sleeper Hit' | "Critics' Pick" | 'Mid';

export interface DevFilm {
  t: string; // title
  d: string; // US release date
  s: string; // studio
  dir: string; // director
  lead: string; // lead actor
  g: string; // genre ('' = not yet confirmed)
  cat: Tier;
  proj: number; // demo projected opening weekend, worldwide, $M
}

export const DEV_FILMS: DevFilm[] = [
  {"t":"Violent Night 2","d":"2026-12-04","s":"Universal","dir":"Tommy Wirkola","lead":"David Harbour","g":"Action","cat":"Mid","proj":55},
  {"t":"Behemoth!","d":"2026-12-04","s":"Searchlight","dir":"Tony Gilroy","lead":"Pedro Pascal","g":"Genre TBC","cat":"Critics' Pick","proj":20},
  {"t":"The Gallerist","d":"2026-12-04","s":"Roadside / Vertical","dir":"Cathy Yan","lead":"Natalie Portman","g":"Genre TBC","cat":"Critics' Pick","proj":6},
  {"t":"Zero A.D.: The Birth of Christ","d":"2026-12-11","s":"Angel Studios","dir":"Alejandro Gómez Monteverde","lead":"Deva Cassel","g":"Drama","cat":"Sleeper Hit","proj":8},
  {"t":"The Debut","d":"2026-12-11","s":"A24","dir":"Jesse Eisenberg","lead":"Julianne Moore","g":"Drama","cat":"Critics' Pick","proj":5},
  {"t":"Avengers: Doomsday","d":"2026-12-18","s":"Disney (Marvel)","dir":"Anthony and Joe Russo","lead":"Robert Downey Jr.","g":"Superhero","cat":"Blockbuster","proj":650},
  {"t":"Dune: Part Three","d":"2026-12-18","s":"Warner Bros.","dir":"Denis Villeneuve","lead":"Timothée Chalamet","g":"Sci-Fi","cat":"Blockbuster","proj":330},
  {"t":"The Angry Birds Movie 3","d":"2026-12-23","s":"Paramount","dir":"John Rice","lead":"Jason Sudeikis","g":"Animation","cat":"Mid","proj":55},
  {"t":"Jumanji: Open World","d":"2026-12-25","s":"Sony (Columbia)","dir":"Jake Kasdan","lead":"Dwayne Johnson","g":"Adventure","cat":"Blockbuster","proj":200},
  {"t":"Werwulf","d":"2026-12-25","s":"Focus Features","dir":"Robert Eggers","lead":"Aaron Taylor-Johnson","g":"Horror","cat":"Critics' Pick","proj":55},
  {"t":"Mr. Irrelevant","d":"2026-12-25","s":"Paramount","dir":"Jonathan Levine","lead":"David Corenswet","g":"Drama","cat":"Mid","proj":25},
  {"t":"Artificial","d":"2026-12-25","s":"Neon","dir":"Luca Guadagnino","lead":"Andrew Garfield","g":"Drama","cat":"Critics' Pick","proj":8},
  {"t":"Pendulum","d":"2027-01-01","s":"Vertical","dir":"Mark Heyman","lead":"Joseph Gordon-Levitt","g":"Genre TBC","cat":"Sleeper Hit","proj":2},
  {"t":"Hurricanna","d":"2027-01-08","s":"Magenta Light Studios","dir":"Francesca Gregorini","lead":"Sylvia Hoeks","g":"Genre TBC","cat":"Critics' Pick","proj":1.5},
  {"t":"Children of Blood and Bone","d":"2027-01-15","s":"Paramount","dir":"Gina Prince-Bythewood","lead":"Thuso Mbedu","g":"Fantasy","cat":"Mid","proj":70},
  {"t":"The Beekeeper 2","d":"2027-01-15","s":"Amazon MGM","dir":"Timo Tjahjanto","lead":"Jason Statham","g":"Action","cat":"Mid","proj":60},
  {"t":"River","d":"2027-01-15","s":"Universal","dir":"Joshua Giuliano","lead":"Jane Levy","g":"Horror","cat":"Sleeper Hit","proj":30},
  {"t":"Animal Friends","d":"2027-01-22","s":"Warner Bros.","dir":"Peter Atencio","lead":"Ryan Reynolds","g":"Comedy","cat":"Mid","proj":50},
  {"t":"Air Bud Returns","d":"2027-01-22","s":"Cineverse","dir":"Robert Vince","lead":"Aydin Artis","g":"Family","cat":"Sleeper Hit","proj":2},
  {"t":"The Third Parent","d":"2027-01-22","s":"Bleecker Street","dir":"Daniel Michaels","lead":"Rob Lowe","g":"Genre TBC","cat":"Sleeper Hit","proj":2.5},
  {"t":"The Rescue","d":"2027-01-29","s":"Paramount","dir":"Potsy Ponciroli","lead":"Brandon Sklenar","g":"Thriller","cat":"Sleeper Hit","proj":14},
  {"t":"Karoshi","d":"2027-01-29","s":"Lionsgate","dir":"Takashi Doscher","lead":"Teo Yoo","g":"Action","cat":"Sleeper Hit","proj":10},
  {"t":"Drag","d":"2027-01-29","s":"Briarcliff","dir":"Raviv Ullman and Greg Yagolnitzer","lead":"Lizzy Caplan","g":"Genre TBC","cat":"Critics' Pick","proj":1.5},
  {"t":"Ice Age: Boiling Point","d":"2027-02-05","s":"20th Century","dir":"John C. Donkin","lead":"Ray Romano","g":"Animation","cat":"Blockbuster","proj":120},
  {"t":"Remain","d":"2027-02-05","s":"Warner Bros.","dir":"M. Night Shyamalan","lead":"Jake Gyllenhaal","g":"Genre TBC","cat":"Sleeper Hit","proj":45},
  {"t":"The Comeback King","d":"2027-02-05","s":"Universal","dir":"Judd Apatow","lead":"Glen Powell","g":"Comedy","cat":"Mid","proj":28},
  {"t":"Wishful Thinking","d":"2027-02-12","s":"Sony Pictures Classics","dir":"Graham Parkes","lead":"Maya Hawke","g":"Romance","cat":"Critics' Pick","proj":4},
  {"t":"CoComelon: The Movie","d":"2027-02-19","s":"Universal","dir":"Kat Good","lead":"SZA","g":"Animation","cat":"Mid","proj":40},
  {"t":"Wife & Dog","d":"2027-02-19","s":"Black Bear","dir":"Guy Ritchie","lead":"Benedict Cumberbatch","g":"Genre TBC","cat":"Critics' Pick","proj":18},
  {"t":"The Revenge of La Llorona","d":"2027-02-26","s":"Warner Bros. (New Line)","dir":"Santiago Menghini","lead":"Monica Raymund","g":"Horror","cat":"Sleeper Hit","proj":35},
  {"t":"K-Pop: The Debut","d":"2027-02-26","s":"Paramount","dir":"Benson Lee","lead":"Ji-young Yoo","g":"Genre TBC","cat":"Mid","proj":25},
  {"t":"Live Like That","d":"2027-02-26","s":"Affirm Films","dir":"Dito Montiel","lead":"Esai Morales","g":"Genre TBC","cat":"Sleeper Hit","proj":4},
  {"t":"Gatto","d":"2027-03-05","s":"Disney (Pixar)","dir":"Enrico Casarosa","lead":"Mark Ruffalo","g":"Animation","cat":"Blockbuster","proj":150},
  {"t":"The Thomas Crown Affair","d":"2027-03-05","s":"Amazon MGM","dir":"Michael B. Jordan","lead":"Michael B. Jordan","g":"Crime","cat":"Mid","proj":55},
  {"t":"The Exorcist: Martyrs","d":"2027-03-12","s":"Universal","dir":"Mike Flanagan","lead":"Scarlett Johansson","g":"Horror","cat":"Mid","proj":80},
  {"t":"Sonic the Hedgehog 4","d":"2027-03-19","s":"Paramount","dir":"Jeff Fowler","lead":"Ben Schwartz","g":"Family","cat":"Blockbuster","proj":200},
  {"t":"The Nightingale","d":"2027-03-19","s":"Sony (TriStar)","dir":"Michael Morris","lead":"Dakota Fanning","g":"Period","cat":"Critics' Pick","proj":18},
  {"t":"Godzilla x Kong: Supernova","d":"2027-03-26","s":"Warner Bros.","dir":"Grant Sputore","lead":"Kaitlyn Dever","g":"Sci-Fi","cat":"Blockbuster","proj":300},
  {"t":"Day Drinker","d":"2027-03-26","s":"Lionsgate","dir":"Marc Webb","lead":"Johnny Depp","g":"Genre TBC","cat":"Sleeper Hit","proj":14},
  {"t":"The Saviors","d":"2027-03-26","s":"Vertical","dir":"Kevin Hamedani","lead":"Adam Scott","g":"Genre TBC","cat":"Sleeper Hit","proj":2},
];
