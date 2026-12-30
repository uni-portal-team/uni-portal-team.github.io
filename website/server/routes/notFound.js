const express = require("express");
const path = require("path");

const router = express.Router();

const notFoundPage = path.join(__dirname, "..", "public", "html", "page404.html");

/**
 * ✅ /404 route - returns the 404 page with HTTP 404 status
 */
router.get("/404", (req, res) => {
  res.status(404).sendFile(notFoundPage);
});

/**
 * ✅ Catch-all handler
 * This runs ONLY if no previous route matched.
 *
 * Option B (REDIRECT): redirect to /404 (URL changes)
 * NOTE: the redirect response is 302, then /404 returns 404.
 */
router.use((req, res) => {
  return res.redirect(302, "/404");
});

/**
 * Option A (RECOMMENDED): show 404 page directly with status 404 (URL stays same)
 * Uncomment below and comment the redirect block above if you prefer this behavior.
 */
// router.use((req, res) => {
//   return res.status(404).sendFile(notFoundPage);
// });

module.exports = router;
