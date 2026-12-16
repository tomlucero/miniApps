/*
  CSU Bookstore Carousel behavior
  File: bk-carousel.js (version 3)
  Purpose:
  - Per-slide dates: a slide with data-slide-start and/or data-slide-end is
    taken out of the carousel on the days it is not live, before the slideshow
    starts. The dots are rebuilt to match the slides that are left.
  - If no slide in a carousel is live, the carousel steps aside: its block is
    marked as ended and bk-scheduler.js picks the next live campaign or the
    evergreen fallback.
  - Pause the carousel while keyboard focus is inside it, and start it again
    when focus leaves.

  Per-slide dates:
  <div class="carousel-item" data-slide-start="2026-12-23" data-slide-end="2027-01-15">
  - data-slide-start is inclusive, data-slide-end is inclusive through 11:59:59 pm.
  - Dates use local browser time and YYYY-MM-DD format.
  - A date that cannot be read keeps the slide out, so a typo never shows a
    slide early.

  Works for any carousel with the bk-carousel class, whatever its ID, so each
  dated carousel can have its own unique ID.
*/

(function () {
  "use strict";

  var ENDED_DATE = "1900-01-01";

  function parseLocalDate(value) {
    var match = String(value || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (!match) {
      return null;
    }

    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }

  function isSlideLive(item, now) {
    var hasStart = item.hasAttribute("data-slide-start");
    var hasEnd = item.hasAttribute("data-slide-end");
    var start = parseLocalDate(item.getAttribute("data-slide-start"));
    var end = parseLocalDate(item.getAttribute("data-slide-end"));

    if ((hasStart && !start) || (hasEnd && !end)) {
      return false;
    }

    if (end) {
      end.setHours(23, 59, 59, 999);
    }

    if (start && now < start) {
      return false;
    }

    if (end && now > end) {
      return false;
    }

    return true;
  }

  // The first slide on the page carries the h1. If that slide was taken out,
  // the first slide left gets it, so the page keeps exactly one h1.
  function fixHeadings(items) {
    var hasH1 = items.some(function (item) {
      return item.querySelector("h1.bk-carousel__title");
    });
    var title;
    var h1;

    if (hasH1 || !items.length) {
      return;
    }

    title = items[0].querySelector(".bk-carousel__title");

    if (!title || title.tagName === "H1") {
      return;
    }

    h1 = document.createElement("h1");
    h1.className = title.className;

    while (title.firstChild) {
      h1.appendChild(title.firstChild);
    }

    title.parentNode.replaceChild(h1, title);
  }

  function rebuildIndicators(carousel, count) {
    var indicators = carousel.querySelector(".carousel-indicators");
    var target = "#" + carousel.id;
    var i;
    var button;

    if (!indicators) {
      return;
    }

    indicators.innerHTML = "";

    for (i = 0; i < count; i += 1) {
      button = document.createElement("button");
      button.type = "button";
      button.setAttribute("data-bs-target", target);
      button.setAttribute("data-bs-slide-to", String(i));
      button.setAttribute("aria-label", "Slide " + (i + 1));

      if (i === 0) {
        button.className = "active";
        button.setAttribute("aria-current", "true");
      }

      indicators.appendChild(button);
    }

    indicators.hidden = count < 2;
  }

  function showControls(carousel, show) {
    Array.prototype.forEach.call(
      carousel.querySelectorAll(".carousel-control-prev, .carousel-control-next"),
      function (control) {
        control.hidden = !show;
      }
    );
  }

  // A carousel with no live slides steps aside: its block is marked as ended
  // and the scheduler picks again, so the next live campaign or the evergreen
  // fallback shows instead of an empty box.
  function stepAside(carousel) {
    var block = carousel.closest ? carousel.closest(".bk-carousel-block") : null;
    var grouped = Boolean(
      block &&
      block.hasAttribute("data-schedule-group") &&
      !block.hasAttribute("data-fallback")
    );

    // Marked as ended even if the scheduler has not run yet, so that when it
    // does run it never picks this empty carousel.
    if (grouped) {
      block.setAttribute("data-bk-no-live-slides", "true");
      block.setAttribute("data-end", ENDED_DATE);
    }

    if (
      grouped &&
      window.BKContentScheduler &&
      typeof window.BKContentScheduler.update === "function"
    ) {
      window.BKContentScheduler.update();
      init();
      return;
    }

    // No scheduler to fall back on: hide the empty carousel.
    if (block) {
      block.hidden = true;
    } else {
      carousel.hidden = true;
    }
  }

  // Takes out the slides that are not live today. Returns how many are left.
  function applySlideDates(carousel, now) {
    var inner = carousel.querySelector(".carousel-inner");
    var all;
    var live;

    if (!inner || carousel.getAttribute("data-bk-slides-dated") === "true") {
      return inner ? inner.querySelectorAll(".carousel-item").length : 0;
    }

    carousel.setAttribute("data-bk-slides-dated", "true");
    all = Array.prototype.slice.call(inner.querySelectorAll(".carousel-item"));
    live = all.filter(function (item) {
      return isSlideLive(item, now);
    });

    if (live.length === all.length) {
      return live.length;
    }

    all.forEach(function (item) {
      if (live.indexOf(item) === -1) {
        item.parentNode.removeChild(item);
      }
      item.classList.remove("active");
    });

    if (live.length) {
      live[0].classList.add("active");
    }

    fixHeadings(live);
    rebuildIndicators(carousel, live.length);
    showControls(carousel, live.length > 1);

    return live.length;
  }

  function setUpCarousel(carousel) {
    var carouselInstance;

    if (carousel.getAttribute("data-bk-carousel-ready") === "true") {
      return;
    }

    if (!applySlideDates(carousel, new Date())) {
      stepAside(carousel);
      return;
    }

    if (!window.bootstrap || !window.bootstrap.Carousel) {
      return;
    }

    carousel.setAttribute("data-bk-carousel-ready", "true");

    carouselInstance = window.bootstrap.Carousel.getOrCreateInstance(carousel, {
      interval: 9000,
      pause: "hover",
      ride: "carousel",
      touch: true
    });

    carousel.addEventListener("focusin", function () {
      carouselInstance.pause();
    });

    carousel.addEventListener("focusout", function () {
      window.setTimeout(function () {
        if (!carousel.contains(document.activeElement)) {
          carouselInstance.cycle();
        }
      }, 0);
    });
  }

  // Slide dates are applied even when Bootstrap is not loaded yet, so
  // Bootstrap's own start-up later never sees a slide that is not live.
  function init() {
    Array.prototype.forEach.call(
      document.querySelectorAll(".bk-carousel"),
      setUpCarousel
    );
  }

  window.BKCarousel = {
    setUp: setUpCarousel,
    isSlideLive: isSlideLive
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  // If Bootstrap arrives after the page is ready, start any carousel that
  // was waiting for it.
  window.addEventListener("load", init);
})();
