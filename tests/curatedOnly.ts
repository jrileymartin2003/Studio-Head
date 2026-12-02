// Import this first in tests that depend on the exact built-in film list, so a downloaded filmData.json cannot change their results.
process.env.GAMES_CURATED_ONLY = '1';
