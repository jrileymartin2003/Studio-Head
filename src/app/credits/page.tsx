import type { Metadata } from 'next';
import { LegalPage } from '../../ui/LegalPage';

export const metadata: Metadata = { title: 'Credits & data · Studio Head', description: 'Where Studio Head’s film data, images and type come from.' };

export default function Credits() {
  return (
    <LegalPage title="Credits &amp; data">
      <h2>Film data</h2>
      <p>Release dates, studios and credits for the season are compiled from Wikipedia’s lists of upcoming films, available under the <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener noreferrer" target="_blank">Creative Commons Attribution-ShareAlike 4.0 licence</a>. Dates can still move.</p>
      <p>Posters, film details and where-to-watch information come from <a href="https://www.themoviedb.org/" rel="noopener noreferrer" target="_blank">The Movie Database (TMDB)</a>, with streaming availability from JustWatch through TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      <p>Opening projections are illustrative game estimates, not box-office forecasts. In a live league, box-office, critic and audience numbers are entered or confirmed by the league’s Head of Production.</p>

      <h2>Films, studios and people</h2>
      <p>All film titles, posters, logos and studio names are trademarks or copyrights of their owners and are shown only to identify the films. Studio Head is not affiliated with or endorsed by any of them. The site’s look is inspired by classic crime films and is not connected to any film’s makers. Real actors and directors appear in the games by name only; fees and chemistry are invented for play.</p>

      <h2>Type and code</h2>
      <p>Cormorant Garamond, Schibsted Grotesk, Barlow Condensed, IBM Plex Mono and Permanent Marker are used under the SIL Open Font License. Animation by GSAP; smooth scrolling by Lenis.</p>
    </LegalPage>
  );
}
