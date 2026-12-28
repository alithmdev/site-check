# Site Check

**[Use it: alithm.dev/site-check](https://alithm.dev/site-check)**

Type in a small business website. It opens the front page and up to five pages where customers ask for something, then says in plain words what doesn’t work. It also asks up to four booking links or PDF files whether they are still there.

<img src="docs/phone.png" width="300" alt="Site Check on a phone, after opening six pages of a website and finding nothing broken">

## Why

A dead “Get a quote” button looks fine. The owner never taps it, and the customer just leaves. Of [1,580 local business sites checked in October 2026](https://leadkestrel.com/insights/local-business-website-check-2026) by a company that sells monitoring, 25 had a broken contact or booking page and 14 had an empty phone link. So most sites are fine. If yours isn’t, you want to know today.

Most website checkers give a score for speed and search. This one only asks: can a customer reach you?

## What it looks for

- Quote and booking buttons that go nowhere, only back to the front page, or to a page that is gone. If it isn’t sure, it says “tap this one yourself” and doesn’t call it broken
- A phone number that can’t be tapped, dials another number than the one shown, or has the wrong number of digits. Two numbers that look almost the same
- Email links with no address or a misspelled one
- Forms that are missing, can’t be sent, or send the answers without protection
- Raw code, sample emails, sample addresses, an old copyright year and empty social links left over from the website builder
- No phone layout, menu links that lead to an error or in circles, pages in frames, odd letters, a broken certificate

## What it can’t see

It reads the page, it doesn’t look at it like a person. Buttons and forms that a script draws later can hide from it, and it says so when that happens. It never fills in or sends a form, so it can’t tell if yours reaches you. A site that blocks it or answers slowly is never called broken.

## From the terminal

Needs Node.js 20 or newer.

```bash
npx github:alithmdev/site-check example.com
npm start      # the web page on your own computer, after cloning
```

`--json` for programs. It exits with 1 when something is broken, so it can run on a schedule.

It refuses local and private addresses and follows at most five redirects. It doesn’t look up where a name points, so keep `npm start` on your own computer. Please check your own sites, or ones you have a reason to look at.

## Work on it

```bash
npm test          # no packages to install
npm run build     # puts web/ and src/ into the one file index.html
```

## Ideas and mistakes

Found something it gets wrong? [Open an issue](https://github.com/alithmdev/site-check/issues) with the example. Leave out names, numbers and anything private.

More free tools: [alithm.dev](https://alithm.dev). Designed by Ali Ibrahim, code written by AI coding agents, [MIT](LICENSE).
