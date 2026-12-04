// Curated film and top-billed cast table for the daily games. Built in so puzzles work offline and every
// puzzle can be checked for a solution. Casts are the principal billed actors, not full credits.
// Format per line: Title | Year | Actor; Actor; ...
const RAW = `
The Dark Knight|2008|Christian Bale; Heath Ledger; Aaron Eckhart; Michael Caine; Maggie Gyllenhaal; Gary Oldman; Morgan Freeman
Batman Begins|2005|Christian Bale; Michael Caine; Liam Neeson; Katie Holmes; Gary Oldman; Cillian Murphy; Morgan Freeman
Inception|2010|Leonardo DiCaprio; Joseph Gordon-Levitt; Elliot Page; Tom Hardy; Ken Watanabe; Cillian Murphy; Michael Caine
The Prestige|2006|Hugh Jackman; Christian Bale; Michael Caine; Scarlett Johansson; David Bowie
Oppenheimer|2023|Cillian Murphy; Emily Blunt; Matt Damon; Robert Downey Jr.; Florence Pugh
Interstellar|2014|Matthew McConaughey; Anne Hathaway; Jessica Chastain; Michael Caine; Matt Damon
Dunkirk|2017|Fionn Whitehead; Tom Hardy; Cillian Murphy; Kenneth Branagh; Mark Rylance
The Wolf of Wall Street|2013|Leonardo DiCaprio; Jonah Hill; Margot Robbie; Matthew McConaughey; Jean Dujardin
Titanic|1997|Leonardo DiCaprio; Kate Winslet; Billy Zane; Kathy Bates; Bill Paxton
Revolutionary Road|2008|Leonardo DiCaprio; Kate Winslet; Michael Shannon; Kathy Bates
Eternal Sunshine of the Spotless Mind|2004|Jim Carrey; Kate Winslet; Kirsten Dunst; Mark Ruffalo; Elijah Wood
The Truman Show|1998|Jim Carrey; Ed Harris; Laura Linney; Noah Emmerich
Pulp Fiction|1994|John Travolta; Samuel L. Jackson; Uma Thurman; Bruce Willis; Harvey Keitel; Tim Roth
Kill Bill: Vol. 1|2003|Uma Thurman; Lucy Liu; Vivica A. Fox; Daryl Hannah; David Carradine
Django Unchained|2012|Jamie Foxx; Christoph Waltz; Leonardo DiCaprio; Kerry Washington; Samuel L. Jackson
Once Upon a Time in Hollywood|2019|Leonardo DiCaprio; Brad Pitt; Margot Robbie; Al Pacino; Kurt Russell
Fight Club|1999|Brad Pitt; Edward Norton; Helena Bonham Carter; Meat Loaf
Se7en|1995|Brad Pitt; Morgan Freeman; Gwyneth Paltrow; Kevin Spacey
Ocean's Eleven|2001|George Clooney; Brad Pitt; Matt Damon; Julia Roberts; Andy Garcia; Don Cheadle
Good Will Hunting|1997|Matt Damon; Robin Williams; Ben Affleck; Minnie Driver; Stellan Skarsgård
The Departed|2006|Leonardo DiCaprio; Matt Damon; Jack Nicholson; Mark Wahlberg; Martin Sheen
The Shawshank Redemption|1994|Tim Robbins; Morgan Freeman; Bob Gunton; William Sadler
Forrest Gump|1994|Tom Hanks; Robin Wright; Gary Sinise; Sally Field
Cast Away|2000|Tom Hanks; Helen Hunt; Nick Searcy
Saving Private Ryan|1998|Tom Hanks; Matt Damon; Tom Sizemore; Edward Burns; Barry Pepper
Catch Me If You Can|2002|Leonardo DiCaprio; Tom Hanks; Christopher Walken; Martin Sheen; Amy Adams
Toy Story|1995|Tom Hanks; Tim Allen; Don Rickles; Jim Varney
Apollo 13|1995|Tom Hanks; Kevin Bacon; Bill Paxton; Gary Sinise; Ed Harris
A Few Good Men|1992|Tom Cruise; Jack Nicholson; Demi Moore; Kevin Bacon; Kevin Pollak; Kiefer Sutherland
Top Gun|1986|Tom Cruise; Kelly McGillis; Val Kilmer; Anthony Edwards; Tom Skerritt
Jerry Maguire|1996|Tom Cruise; Cuba Gooding Jr.; Renée Zellweger
Rain Man|1988|Dustin Hoffman; Tom Cruise; Valeria Golino
Mission: Impossible|1996|Tom Cruise; Jon Voight; Emmanuelle Béart; Jean Reno; Ving Rhames
Mission: Impossible – Fallout|2018|Tom Cruise; Henry Cavill; Ving Rhames; Simon Pegg; Rebecca Ferguson
Edge of Tomorrow|2014|Tom Cruise; Emily Blunt; Bill Paxton; Brendan Gleeson
Man of Steel|2013|Henry Cavill; Amy Adams; Michael Shannon; Russell Crowe; Kevin Costner
Gladiator|2000|Russell Crowe; Joaquin Phoenix; Connie Nielsen; Oliver Reed; Richard Harris
Les Misérables|2012|Hugh Jackman; Russell Crowe; Anne Hathaway; Amanda Seyfried; Eddie Redmayne
Joker|2019|Joaquin Phoenix; Robert De Niro; Zazie Beetz; Frances Conroy
Her|2013|Joaquin Phoenix; Scarlett Johansson; Amy Adams; Rooney Mara; Olivia Wilde
Lost in Translation|2003|Bill Murray; Scarlett Johansson; Giovanni Ribisi
Ghostbusters|1984|Bill Murray; Dan Aykroyd; Sigourney Weaver; Harold Ramis; Rick Moranis
Alien|1979|Sigourney Weaver; Tom Skerritt; John Hurt; Ian Holm; Harry Dean Stanton
Avatar|2009|Sam Worthington; Zoe Saldaña; Sigourney Weaver; Stephen Lang; Michelle Rodriguez
Guardians of the Galaxy|2014|Chris Pratt; Zoe Saldaña; Dave Bautista; Vin Diesel; Bradley Cooper
The Avengers|2012|Robert Downey Jr.; Chris Evans; Mark Ruffalo; Chris Hemsworth; Scarlett Johansson; Jeremy Renner; Tom Hiddleston; Samuel L. Jackson
Avengers: Endgame|2019|Robert Downey Jr.; Chris Evans; Mark Ruffalo; Chris Hemsworth; Scarlett Johansson; Jeremy Renner; Josh Brolin
Iron Man|2008|Robert Downey Jr.; Terrence Howard; Jeff Bridges; Gwyneth Paltrow
Sherlock Holmes|2009|Robert Downey Jr.; Jude Law; Rachel McAdams; Mark Strong
Zodiac|2007|Jake Gyllenhaal; Mark Ruffalo; Robert Downey Jr.; Anthony Edwards
Brokeback Mountain|2005|Heath Ledger; Jake Gyllenhaal; Michelle Williams; Anne Hathaway; Anna Faris
Knives Out|2019|Daniel Craig; Chris Evans; Ana de Armas; Jamie Lee Curtis; Michael Shannon; Don Johnson; Toni Collette
Skyfall|2012|Daniel Craig; Javier Bardem; Ralph Fiennes; Naomie Harris; Judi Dench
Casino Royale|2006|Daniel Craig; Eva Green; Mads Mikkelsen; Judi Dench; Jeffrey Wright
No Time to Die|2021|Daniel Craig; Rami Malek; Léa Seydoux; Lashana Lynch; Ana de Armas
Blade Runner 2049|2017|Ryan Gosling; Harrison Ford; Ana de Armas; Jared Leto; Robin Wright
La La Land|2016|Ryan Gosling; Emma Stone; John Legend; J.K. Simmons
Crazy, Stupid, Love.|2011|Steve Carell; Ryan Gosling; Julianne Moore; Emma Stone; Marisa Tomei
Barbie|2023|Margot Robbie; Ryan Gosling; Issa Rae; Kate McKinnon; Simu Liu; America Ferrera
The Big Short|2015|Christian Bale; Steve Carell; Ryan Gosling; Brad Pitt
The Notebook|2004|Ryan Gosling; Rachel McAdams; James Garner; Gena Rowlands; James Marsden
Mean Girls|2004|Lindsay Lohan; Rachel McAdams; Tina Fey; Amanda Seyfried; Lacey Chabert
Raiders of the Lost Ark|1981|Harrison Ford; Karen Allen; Paul Freeman; John Rhys-Davies
Star Wars|1977|Mark Hamill; Harrison Ford; Carrie Fisher; Alec Guinness; Peter Cushing
Star Wars: The Force Awakens|2015|Daisy Ridley; John Boyega; Oscar Isaac; Adam Driver; Harrison Ford; Carrie Fisher
The Fugitive|1993|Harrison Ford; Tommy Lee Jones; Sela Ward; Joe Pantoliano
Men in Black|1997|Tommy Lee Jones; Will Smith; Linda Fiorentino; Vincent D'Onofrio
No Country for Old Men|2007|Tommy Lee Jones; Javier Bardem; Josh Brolin; Woody Harrelson; Kelly Macdonald
Pirates of the Caribbean: The Curse of the Black Pearl|2003|Johnny Depp; Geoffrey Rush; Orlando Bloom; Keira Knightley
Edward Scissorhands|1990|Johnny Depp; Winona Ryder; Dianne Wiest; Anthony Michael Hall; Alan Arkin
Black Swan|2010|Natalie Portman; Mila Kunis; Vincent Cassel; Barbara Hershey; Winona Ryder
Thor|2011|Chris Hemsworth; Natalie Portman; Tom Hiddleston; Anthony Hopkins; Idris Elba
Thor: Ragnarok|2017|Chris Hemsworth; Tom Hiddleston; Cate Blanchett; Idris Elba; Jeff Goldblum; Tessa Thompson; Mark Ruffalo
Rush|2013|Chris Hemsworth; Daniel Brühl; Olivia Wilde; Alexandra Maria Lara
The Silence of the Lambs|1991|Jodie Foster; Anthony Hopkins; Scott Glenn; Ted Levine
Taxi Driver|1976|Robert De Niro; Jodie Foster; Cybill Shepherd; Harvey Keitel
The Remains of the Day|1993|Anthony Hopkins; Emma Thompson; Christopher Reeve; Hugh Grant
Love Actually|2003|Hugh Grant; Colin Firth; Emma Thompson; Liam Neeson; Keira Knightley; Alan Rickman
Pride & Prejudice|2005|Keira Knightley; Matthew Macfadyen; Donald Sutherland; Judi Dench; Rosamund Pike
Notting Hill|1999|Julia Roberts; Hugh Grant; Rhys Ifans; Emma Chambers
Pretty Woman|1990|Richard Gere; Julia Roberts; Jason Alexander; Laura San Giacomo; Hector Elizondo
Erin Brockovich|2000|Julia Roberts; Albert Finney; Aaron Eckhart; Marg Helgenberger
Little Women|2019|Saoirse Ronan; Emma Watson; Florence Pugh; Eliza Scanlen; Timothée Chalamet; Laura Dern; Meryl Streep
Lady Bird|2017|Saoirse Ronan; Laurie Metcalf; Tracy Letts; Lucas Hedges; Timothée Chalamet
Dune|2021|Timothée Chalamet; Rebecca Ferguson; Oscar Isaac; Josh Brolin; Zendaya; Jason Momoa; Javier Bardem
Call Me by Your Name|2017|Timothée Chalamet; Armie Hammer; Michael Stuhlbarg; Amira Casar
Spider-Man: No Way Home|2021|Tom Holland; Zendaya; Benedict Cumberbatch; Jacob Batalon; Jon Favreau
Doctor Strange|2016|Benedict Cumberbatch; Chiwetel Ejiofor; Rachel McAdams; Tilda Swinton; Mads Mikkelsen
The Imitation Game|2014|Benedict Cumberbatch; Keira Knightley; Matthew Goode; Mark Strong
12 Years a Slave|2013|Chiwetel Ejiofor; Michael Fassbender; Benedict Cumberbatch; Lupita Nyong'o; Brad Pitt
Black Panther|2018|Chadwick Boseman; Michael B. Jordan; Lupita Nyong'o; Danai Gurira; Martin Freeman
Creed|2015|Michael B. Jordan; Sylvester Stallone; Tessa Thompson; Phylicia Rashad
Rocky|1976|Sylvester Stallone; Talia Shire; Burt Young; Burgess Meredith; Carl Weathers
Predator|1987|Arnold Schwarzenegger; Carl Weathers; Elpidia Carrillo; Bill Duke
The Terminator|1984|Arnold Schwarzenegger; Michael Biehn; Linda Hamilton
Terminator 2: Judgment Day|1991|Arnold Schwarzenegger; Linda Hamilton; Edward Furlong; Robert Patrick
Twins|1988|Arnold Schwarzenegger; Danny DeVito; Kelly Preston
The Matrix|1999|Keanu Reeves; Laurence Fishburne; Carrie-Anne Moss; Hugo Weaving
John Wick|2014|Keanu Reeves; Michael Nyqvist; Alfie Allen; Willem Dafoe; Ian McShane
Speed|1994|Keanu Reeves; Sandra Bullock; Dennis Hopper; Jeff Daniels
Gravity|2013|Sandra Bullock; George Clooney
The Blind Side|2009|Sandra Bullock; Tim McGraw; Quinton Aaron; Kathy Bates
Up in the Air|2009|George Clooney; Vera Farmiga; Anna Kendrick; Jason Bateman
Pitch Perfect|2012|Anna Kendrick; Rebel Wilson; Brittany Snow; Anna Camp; Skylar Astin
Bridesmaids|2011|Kristen Wiig; Maya Rudolph; Rose Byrne; Melissa McCarthy; Chris O'Dowd
Spy|2015|Melissa McCarthy; Jason Statham; Rose Byrne; Jude Law; Miranda Hart
Superbad|2007|Jonah Hill; Michael Cera; Christopher Mintz-Plasse; Emma Stone; Seth Rogen
Knocked Up|2007|Seth Rogen; Katherine Heigl; Paul Rudd; Leslie Mann
Anchorman: The Legend of Ron Burgundy|2004|Will Ferrell; Christina Applegate; Paul Rudd; Steve Carell; David Koechner
The 40-Year-Old Virgin|2005|Steve Carell; Catherine Keener; Paul Rudd; Seth Rogen; Romany Malco
Elf|2003|Will Ferrell; James Caan; Bob Newhart; Zooey Deschanel; Mary Steenburgen
Step Brothers|2008|Will Ferrell; John C. Reilly; Mary Steenburgen; Richard Jenkins
Get Out|2017|Daniel Kaluuya; Allison Williams; Catherine Keener; Bradley Whitford; Lil Rel Howery
Us|2019|Lupita Nyong'o; Winston Duke; Elisabeth Moss; Tim Heidecker
Mad Max: Fury Road|2015|Tom Hardy; Charlize Theron; Nicholas Hoult; Hugh Keays-Byrne; Zoë Kravitz
The Revenant|2015|Leonardo DiCaprio; Tom Hardy; Domhnall Gleeson; Will Poulter
The Hunger Games|2012|Jennifer Lawrence; Josh Hutcherson; Liam Hemsworth; Woody Harrelson; Elizabeth Banks
Silver Linings Playbook|2012|Bradley Cooper; Jennifer Lawrence; Robert De Niro; Jacki Weaver; Chris Tucker
American Hustle|2013|Christian Bale; Bradley Cooper; Amy Adams; Jeremy Renner; Jennifer Lawrence
The Hangover|2009|Bradley Cooper; Ed Helms; Zach Galifianakis; Justin Bartha; Heather Graham
Goodfellas|1990|Robert De Niro; Ray Liotta; Joe Pesci; Lorraine Bracco; Paul Sorvino
The Godfather|1972|Marlon Brando; Al Pacino; James Caan; Robert Duvall; Diane Keaton
Heat|1995|Al Pacino; Robert De Niro; Val Kilmer; Jon Voight; Tom Sizemore
Scarface|1983|Al Pacino; Michelle Pfeiffer; Steven Bauer; Mary Elizabeth Mastrantonio
The Devil Wears Prada|2006|Meryl Streep; Anne Hathaway; Emily Blunt; Stanley Tucci
Mamma Mia!|2008|Meryl Streep; Amanda Seyfried; Pierce Brosnan; Colin Firth; Julie Walters
Doubt|2008|Meryl Streep; Philip Seymour Hoffman; Amy Adams; Viola Davis
A Quiet Place|2018|Emily Blunt; John Krasinski; Millicent Simmonds; Noah Jupe
Sicario|2015|Emily Blunt; Benicio del Toro; Josh Brolin; Daniel Kaluuya
Logan|2017|Hugh Jackman; Patrick Stewart; Dafne Keen
X-Men|2000|Hugh Jackman; Patrick Stewart; Ian McKellen; Famke Janssen; Halle Berry
The Lord of the Rings: The Fellowship of the Ring|2001|Elijah Wood; Ian McKellen; Viggo Mortensen; Orlando Bloom; Cate Blanchett; Sean Bean; Liv Tyler
Elizabeth|1998|Cate Blanchett; Geoffrey Rush; Joseph Fiennes; Richard Attenborough
Blue Jasmine|2013|Cate Blanchett; Alec Baldwin; Sally Hawkins; Peter Sarsgaard; Bobby Cannavale
Jurassic Park|1993|Sam Neill; Laura Dern; Jeff Goldblum; Richard Attenborough; Samuel L. Jackson
Marriage Story|2019|Scarlett Johansson; Adam Driver; Laura Dern; Alan Alda; Ray Liotta
Ex Machina|2014|Domhnall Gleeson; Alicia Vikander; Oscar Isaac
Poor Things|2023|Emma Stone; Mark Ruffalo; Willem Dafoe; Ramy Youssef
The Favourite|2018|Olivia Colman; Emma Stone; Rachel Weisz; Nicholas Hoult
Die Hard|1988|Bruce Willis; Alan Rickman; Bonnie Bedelia; Alexander Godunov
The Sixth Sense|1999|Bruce Willis; Haley Joel Osment; Toni Collette; Olivia Williams
Harry Potter and the Sorcerer's Stone|2001|Daniel Radcliffe; Emma Watson; Rupert Grint; Alan Rickman; Maggie Smith
`;

export type Genre = 'Action' | 'Comedy' | 'Drama' | 'Thriller' | 'Horror' | 'Sci-Fi';
/** `genre` and `director` are the main ones. `genres` and `directors` list every one TMDB has (main first); older saved data may lack them. */
export interface Facts { studio: string; gross: number; director: string; genre: Genre; genres?: Genre[]; directors?: string[] }
/** `facts` is present on films pulled from TMDB by `npm run films`; the curated films get theirs from facts.ts. */
export interface Film { id: number; title: string; year: number; cast: string[]; facts?: Facts; tmdbId?: number /* set on films found by live search */; more?: { genres: Genre[]; directors: string[] } /* extra genres and directors TMDB lists for a curated film */ }

export const CURATED: Film[] = RAW.trim().split('\n').map((line, id) => {
  const [title, year, cast] = line.split('|');
  return { id, title, year: Number(year), cast: cast.split(';').map((s) => s.trim()) };
});

// `npm run films` writes up to ~1000 more films here. Empty until you run it. Tests set GAMES_CURATED_ONLY to ignore it.
import generated from './filmData.json';
type Gen = [title: string, year: number, cast: string[], studio: string, gross: number, director: string, genre: Genre, genres?: Genre[], directors?: string[]];
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const seen = new Set(CURATED.map((f) => norm(f.title)));
const curatedByTitle = new Map(CURATED.map((f) => [norm(f.title), f]));
const extra: Film[] = [];
if (typeof process === 'undefined' || process.env.GAMES_CURATED_ONLY !== '1') {
  for (const [title, year, cast, studio, gross, director, genre, genres, directors] of generated as unknown as Gen[]) {
    const k = norm(title);
    if (seen.has(k)) { // a curated film: keep its hand-checked facts but learn every genre and director TMDB lists (same year only, so remakes stay apart)
      const cf = curatedByTitle.get(k);
      if (cf && cf.year === year) cf.more = { genres: [...new Set([genre, ...(genres ?? [])])], directors: [...new Set([director, ...(directors ?? [])].filter(Boolean))] };
      continue;
    }
    if (!cast?.length) continue;
    seen.add(k);
    extra.push({ id: CURATED.length + extra.length, title, year, cast, facts: { studio, gross, director, genre, ...(genres?.length ? { genres } : {}), ...(directors?.length ? { directors } : {}) } });
  }
}
export const FILMS: Film[] = [...CURATED, ...extra];

/** Secret films, poster rounds and puzzle targets come from the most famous films only; guesses can be any film in the list. */
export const POPULAR_COUNT = 1500;
export const POPULAR: Film[] = FILMS.slice(0, POPULAR_COUNT);
