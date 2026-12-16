/*
  CSU Bookstore Evergreen Carousel
  File: bk-evergreen.js
  Purpose: Fill the evergreen fallback block with a random set of slides from
           bk-evergreen-slides.js each time the page loads.

  Page markup (the whole evergreen block is just this):
  <section class="bk-carousel-block" data-schedule-group="home-hero" data-fallback data-evergreen></section>

  Load order in the head: bk-evergreen-slides.js, bk-evergreen.js, bk-carousel.js,
  then bk-scheduler.js (defer). The scheduler calls BKEvergreen.render() only when
  the evergreen block is the one being shown, so its IDs never collide with a
  dated carousel.

  If the slide list is missing or empty, whatever is already inside the block is
  left alone.
*/

(function () {
  "use strict";

  var ID_PREFIX = "bkHomeHero-evergreen";

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function todayKey() {
    var d = new Date();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }

  function isUsable(slide, today) {
    if (!slide || slide.disabled) { return false; }
    if (!slide.desktopImage || !slide.headline) { return false; }
    if (slide.endDate && /^\d{4}-\d{2}-\d{2}$/.test(slide.endDate) && today > slide.endDate) {
      return false;
    }
    return true;
  }

  function shuffle(list) {
    var a = list.slice();
    var i, j, t;
    for (i = a.length - 1; i > 0; i -= 1) {
      j = Math.floor(Math.random() * (i + 1));
      t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // Pinned slides first, then random slides from the rest, up to `show`.
  // Each slide appears at most once, so a repeat is impossible.
  function pick(config) {
    var today = todayKey();
    var usable = (config.slides || []).filter(function (s) { return isUsable(s, today); });
    var show = Number(config.show) > 0 ? Math.floor(Number(config.show)) : 4;
    var pinned = usable.filter(function (s) { return s.pin; });
    var rest = shuffle(usable.filter(function (s) { return !s.pin; }));
    return pinned.concat(rest).slice(0, Math.max(show, pinned.length));
  }

  function headlineHtml(text) {
    var parts = String(text).split(/\[([^\]]+)\]/);
    return parts.map(function (part, i) {
      return i % 2 === 1
        ? '<span class="bk-carousel__highlight">' + esc(part) + "</span>"
        : esc(part);
    }).join("");
  }

  function slideHtml(slide, index) {
    var tag = index === 0 ? "h1" : "h2";
    var mobile = slide.mobileImage || slide.desktopImage;
    var button = slide.primaryText && slide.primaryLink
      ? '<div class="bk-carousel__actions">\n<a class="bk-carousel__btn bk-carousel__btn--light" href="' +
        esc(slide.primaryLink) + '">' + esc(slide.primaryText) +
        ' <span class="bk-carousel__arrow" aria-hidden="true"></span></a>\n</div>\n'
      : "";

    return '<div class="carousel-item' + (index === 0 ? " active" : "") + '">\n' +
      '<div class="bk-carousel__media" aria-hidden="true">\n<picture>\n' +
      '<source media="(max-width: 767px)" srcset="' + esc(mobile) + '">\n' +
      '<img src="' + esc(slide.desktopImage) + '" alt="' + esc(slide.alt) + '">\n' +
      "</picture>\n</div>\n" +
      '<div class="container bk-carousel__content">\n<div class="bk-carousel__panel">\n' +
      (slide.eyebrow ? '<p class="bk-carousel__eyebrow">' + esc(slide.eyebrow) + "</p>\n" : "") +
      "<" + tag + ' class="bk-carousel__title">' + headlineHtml(slide.headline) + "</" + tag + ">\n" +
      (slide.text ? '<p class="bk-carousel__text">' + esc(slide.text) + "</p>\n" : "") +
      button + "</div>\n</div>\n</div>";
  }

  function carouselHtml(slides) {
    var target = "#" + ID_PREFIX;
    var dots = slides.map(function (s, i) {
      return '<button type="button" data-bs-target="' + target + '" data-bs-slide-to="' + i + '"' +
        (i === 0 ? ' class="active" aria-current="true"' : "") +
        ' aria-label="Slide ' + (i + 1) + '"></button>';
    }).join("\n");
    var controls = slides.length > 1
      ? '<button class="carousel-control-prev" type="button" data-bs-target="' + target + '" data-bs-slide="prev" aria-label="Previous slide">\n' +
        '<span class="carousel-control-prev-icon" aria-hidden="true"></span>\n<span class="visually-hidden">Previous campaign</span>\n</button>\n' +
        '<button class="carousel-control-next" type="button" data-bs-target="' + target + '" data-bs-slide="next" aria-label="Next slide">\n' +
        '<span class="carousel-control-next-icon" aria-hidden="true"></span>\n<span class="visually-hidden">Next campaign</span>\n</button>\n'
      : "";

    return '<div id="' + ID_PREFIX + '" class="bk-carousel bk-carousel--full carousel slide" data-bs-ride="carousel" ' +
      'data-bs-interval="9000" data-bs-pause="hover" data-bs-touch="true" aria-label="Featured Bookstore campaigns">\n' +
      (slides.length > 1 ? '<div class="carousel-indicators">\n' + dots + "\n</div>\n" : "") +
      '<div class="carousel-inner">\n' + slides.map(slideHtml).join("\n") + "\n</div>\n" +
      controls + "</div>";
  }

  // Fills one evergreen block. Safe to call more than once: it only fills once.
  function render(container) {
    var config = window.BKEvergreenSlides;
    var slides;
    var carousel;

    if (!container || container.getAttribute("data-bk-evergreen-rendered") === "true") {
      return false;
    }
    if (!config || !config.slides) {
      return false;
    }

    slides = pick(config);
    if (!slides.length) {
      return false;
    }

    container.innerHTML = carouselHtml(slides);
    container.setAttribute("data-bk-evergreen-rendered", "true");

    carousel = container.querySelector(".bk-carousel");
    if (carousel && window.BKCarousel && typeof window.BKCarousel.setUp === "function") {
      window.BKCarousel.setUp(carousel);
    }
    return true;
  }

  window.BKEvergreen = { render: render, pick: pick };
})();
