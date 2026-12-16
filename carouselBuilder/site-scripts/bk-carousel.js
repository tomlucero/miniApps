/*
  CSU Bookstore Carousel behavior
  File: bk-carousel.js
  Purpose: Pause the homepage carousel while keyboard focus is inside it, and
           start it again when focus leaves.

  Works for any carousel with the bk-carousel class, whatever its ID, so each
  dated carousel can have its own unique ID.
*/

(function () {
  "use strict";

  function setUpCarousel(carousel) {
    var carouselInstance;

    if (!window.bootstrap || !window.bootstrap.Carousel) {
      return;
    }

    if (carousel.getAttribute("data-bk-carousel-ready") === "true") {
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

  function init() {
    if (!window.bootstrap || !window.bootstrap.Carousel) {
      return;
    }

    Array.prototype.forEach.call(
      document.querySelectorAll(".bk-carousel"),
      setUpCarousel
    );
  }

  window.BKCarousel = { setUp: setUpCarousel };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
