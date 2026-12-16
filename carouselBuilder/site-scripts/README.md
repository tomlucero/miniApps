# Carousel site scripts

Copies of the scripts the bookstore site loads for the homepage carousel. The site runs the uploaded copies in the File Manager (`StoreFiles/109-SchoolFiles/109-js/`), not these files. Changing a file here does nothing until it is uploaded.

| File here | On the site | What it does |
| --- | --- | --- |
| `bk-scheduler.js` | `109-109-bk-schedulerv3.js` | Shows one carousel per group: the live dated one with the latest start, or the evergreen fallback. |
| `bk-carousel.js` | `109-109-bk-carouselv2.js`, replaced by `109-bk-carouselv3.js` (version 3) | Takes out slides that are not live today (per-slide dates), rebuilds the dots, starts the slideshow, pauses it during keyboard focus. |
| `bk-evergreen.js` | `109-109-bk-evergreen.js` | Fills the evergreen fallback with random slides from the pool. |
| `bk-evergreen-slides.js` | `109-109-bk-evergreen-slides.js` | The evergreen pool. Made by the Carousel Builder. |

Load order in the site header: `bk-evergreen-slides.js`, `bk-evergreen.js`, `bk-carousel.js`, then `bk-scheduler.js` with `defer`.

## Putting per-slide dates live (bk-carousel.js version 3)

1. Upload `bk-carousel.js` to the `109-js` folder as `bk-carouselv3.js`. The File Manager adds one `109-`, so it is served as `109-bk-carouselv3.js`. (The older files are `109-109-` because they were uploaded with a `109-` already in their names.)
2. In the site header, replace the link to `109-109-bk-carouselv2.js` with a link to `109-bk-carouselv3.js`. Replace it, do not add a second link: only one version may load. Keep the v2 file: pointing back to it undoes the change.
3. Only then publish carousels that use the builder's **Show from** / **Show until** slide dates. Carousels without slide dates work the same with version 3.

With version 2 still on the site, slides with dates would all show at once, in every rotation.
