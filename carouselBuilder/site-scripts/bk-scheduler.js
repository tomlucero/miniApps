/*
  CSU Bookstore Content Scheduler
  File: bk-scheduler.js
  Purpose: Show or hide any dated content block using data-start and/or data-end.
           Optionally group blocks so only one shows at a time, with an
           evergreen fallback that shows when no dated block is live.

  Usage:
  <div data-start="2026-08-01" data-end="2026-08-12">...</div>

  Date behavior:
  - data-start is inclusive.
  - data-end is inclusive through 11:59:59 pm.
  - Dates use local browser time and YYYY-MM-DD format.

  Dynamic content:
  - Scheduled elements already on the page are evaluated on load.
  - Scheduled elements inserted later by other scripts are evaluated automatically.

  Grouped usage:
  <section data-schedule-group="home-hero" data-start="2026-11-05" data-end="2026-11-30">...</section>
  <section data-schedule-group="home-hero" data-fallback>...evergreen...</section>

  Group behavior (only for blocks that have data-schedule-group):
  - Only ONE block in a group shows at a time.
  - If several dated blocks are live, the one with the latest data-start wins.
    (Same start date: the one later in the page wins.)
  - If no dated block is live, the block marked data-fallback shows.
  - Blocks that are not showing are taken out of the page (not just hidden),
    so repeated element IDs, such as carousel IDs, can never collide.
    update() puts them back if it is later run for a different date.
  - A data-fallback block with no data-schedule-group is treated as part of
    the group named "default".
  - Blocks without data-schedule-group behave exactly as before (hidden/shown).
  - A winning block that also has data-evergreen is filled by bk-evergreen.js
    (random slides from bk-evergreen-slides.js) when that script is loaded.
*/

(function () {
  "use strict";

  var ACTIVE_CLASS = "is-active";
  var SCHEDULED_SELECTOR = "[data-start], [data-end], [data-fallback]";
  var GROUP_ATTRIBUTE = "data-schedule-group";
  var DEFAULT_GROUP = "default";
  var EARLIEST_START = "0000-01-01";

  // Remembers where grouped blocks that were taken out of the page used to be,
  // so they can be put back later. Each item: { element, marker }.
  var removedBlocks = [];

  // Blocks this script put back itself. The observer skips them so it does
  // not re-check them against a different date.
  var restoredByScheduler = typeof WeakSet === "function" ? new WeakSet() : null;

  function parseLocalDate(value) {
    var match;

    if (!value) {
      return null;
    }

    match = String(value).trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (!match) {
      return null;
    }

    return new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3])
    );
  }

  function parseLocalEndDate(value) {
    var endDate = parseLocalDate(value);

    if (!endDate) {
      return null;
    }

    endDate.setHours(23, 59, 59, 999);

    return endDate;
  }

  function isScheduledElementActive(element, currentDate) {
    var now = currentDate || new Date();
    var startDate = parseLocalDate(element.getAttribute("data-start"));
    var endDate = parseLocalEndDate(element.getAttribute("data-end"));

    if (element.hasAttribute("data-start") && !startDate) {
      return false;
    }

    if (element.hasAttribute("data-end") && !endDate) {
      return false;
    }

    if (startDate && now < startDate) {
      return false;
    }

    if (endDate && now > endDate) {
      return false;
    }

    return true;
  }

  function setScheduledElementState(element, isActive) {
    element.classList.toggle(ACTIVE_CLASS, isActive);
    element.hidden = !isActive;

    if (isActive) {
      element.removeAttribute("aria-hidden");
    } else {
      element.setAttribute("aria-hidden", "true");
    }
  }

  function groupNameFor(element) {
    var name = element.getAttribute(GROUP_ATTRIBUTE);

    if (name && name.trim()) {
      return name.trim();
    }

    return element.hasAttribute("data-fallback") ? DEFAULT_GROUP : "";
  }

  function startKey(element) {
    var value = element.getAttribute("data-start");

    return parseLocalDate(value) ? value.trim() : EARLIEST_START;
  }

  function findRemoved(element) {
    var i;

    for (i = 0; i < removedBlocks.length; i += 1) {
      if (removedBlocks[i].element === element) {
        return removedBlocks[i];
      }
    }

    return null;
  }

  // The node that marks this block's position in the page, whether or not
  // the block is currently in the page.
  function positionNode(element) {
    var removed;

    if (element.parentNode) {
      return element;
    }

    removed = findRemoved(element);

    return removed ? removed.marker : element;
  }

  function isBefore(a, b) {
    return Boolean(
      positionNode(a).compareDocumentPosition(positionNode(b)) & 4
    );
  }

  // Puts a removed block back where it came from.
  // Returns true if the block was put back.
  function restoreElement(element) {
    var removed;

    if (element.parentNode) {
      return false;
    }

    removed = findRemoved(element);

    if (removed && removed.marker.parentNode) {
      if (restoredByScheduler) {
        restoredByScheduler.add(element);
      }

      removed.marker.parentNode.insertBefore(
        element,
        removed.marker.nextSibling
      );

      return true;
    }

    return false;
  }

  // Leaves a marker in the page, then takes the block out of the page.
  function detachElement(element) {
    var removed;

    if (!element.parentNode) {
      return;
    }

    removed = findRemoved(element);

    if (!removed) {
      removed = {
        element: element,
        marker: document.createComment(
          "bk-scheduler: " + groupNameFor(element)
        )
      };
      removedBlocks.push(removed);
    }

    if (removed.marker.parentNode !== element.parentNode) {
      element.parentNode.insertBefore(removed.marker, element);
    }

    element.parentNode.removeChild(element);
  }

  function pickWinner(members, currentDate) {
    var winner = null;
    var fallback = null;

    members.forEach(function (element) {
      if (element.hasAttribute("data-fallback")) {
        if (!fallback) {
          fallback = element;
        }
        return;
      }

      if (!isScheduledElementActive(element, currentDate)) {
        return;
      }

      if (
        !winner ||
        startKey(element) > startKey(winner) ||
        (startKey(element) === startKey(winner) && isBefore(winner, element))
      ) {
        winner = element;
      }
    });

    return winner || fallback;
  }

  // Works out which block in a group should show, using every block in the
  // group on the page, including ones that were taken out earlier.
  // An evergreen block is an empty placeholder. Fill it only when it is the
  // block being shown, so its carousel ID never collides with a dated one.
  function renderEvergreen(element) {
    if (
      element.hasAttribute("data-evergreen") &&
      window.BKEvergreen &&
      typeof window.BKEvergreen.render === "function"
    ) {
      window.BKEvergreen.render(element);
    }
  }

  function resolveGroup(group, currentDate) {
    var members = Array.prototype.slice
      .call(document.querySelectorAll(SCHEDULED_SELECTOR))
      .filter(function (element) {
        return groupNameFor(element) === group;
      });
    var winner;

    removedBlocks.forEach(function (item) {
      if (
        !item.element.parentNode &&
        groupNameFor(item.element) === group &&
        members.indexOf(item.element) === -1
      ) {
        members.push(item.element);
      }
    });

    members.sort(function (a, b) {
      if (a === b) {
        return 0;
      }

      return isBefore(a, b) ? -1 : 1;
    });

    winner = pickWinner(members, currentDate);

    members.forEach(function (element) {
      if (element === winner) {
        if (restoreElement(element)) {
          // Re-check ungrouped scheduled content inside the restored block.
          Array.prototype.forEach.call(
            element.querySelectorAll(SCHEDULED_SELECTOR),
            function (inner) {
              if (!groupNameFor(inner)) {
                setScheduledElementState(
                  inner,
                  isScheduledElementActive(inner, currentDate)
                );
              }
            }
          );
        }
        setScheduledElementState(element, true);
        renderEvergreen(element);
      } else {
        setScheduledElementState(element, false);
        detachElement(element);
      }
    });
  }

  function updateElement(element, currentDate, groupsToResolve) {
    var group;

    /*
      The header (#bk-header) schedules its own messages and alerts with
      full timestamps that this script cannot read. Leave them alone.
    */
    if (element.closest && element.closest("#bk-header")) {
      return;
    }

    group = groupNameFor(element);

    if (group) {
      // Grouped blocks are decided together, once per group.
      groupsToResolve[group] = true;
      return;
    }

    setScheduledElementState(
      element,
      isScheduledElementActive(element, currentDate)
    );
  }

  function updateScheduledContent(options) {
    var settings = options || {};
    var root = settings.root || document;
    var currentDate = settings.currentDate || new Date();
    var groupsToResolve = {};

    /*
      If the root itself is scheduled, evaluate it.
    */
    if (
      root.nodeType === 1 &&
      typeof root.matches === "function" &&
      root.matches(SCHEDULED_SELECTOR)
    ) {
      updateElement(root, currentDate, groupsToResolve);
    }

    /*
      Evaluate scheduled elements contained inside the root.
    */
    if (typeof root.querySelectorAll === "function") {
      var elements = root.querySelectorAll(SCHEDULED_SELECTOR);

      elements.forEach(function (element) {
        updateElement(element, currentDate, groupsToResolve);
      });
    }

    /*
      When a page-wide update runs for a different date, blocks that were
      taken out earlier are not found above, so include their groups too.
    */
    if (root === document) {
      removedBlocks.forEach(function (item) {
        var group = groupNameFor(item.element);

        if (group) {
          groupsToResolve[group] = true;
        }
      });
    }

    Object.keys(groupsToResolve).forEach(function (group) {
      resolveGroup(group, currentDate);
    });
  }

  function startObserver() {
    if (
      !("MutationObserver" in window) ||
      !document.documentElement
    ) {
      return;
    }

    var observer = new MutationObserver(function (mutations) {
      mutations.forEach(function (mutation) {
        mutation.addedNodes.forEach(function (node) {
          if (node.nodeType !== 1) {
            return;
          }

          /*
            This script put the block back itself, so it is already correct.
          */
          if (restoredByScheduler && restoredByScheduler.has(node)) {
            restoredByScheduler.delete(node);
            return;
          }

          /*
            A new block was inserted into the page.
            Check that block and anything scheduled inside it.
          */
          updateScheduledContent({
            root: node,
            currentDate: new Date()
          });
        });
      });
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  function init() {
    /*
      Check everything already on the page.
    */
    updateScheduledContent();

    /*
      Then watch for content added later by other JavaScript files.
    */
    startObserver();
  }

  window.BKContentScheduler = {
    update: updateScheduledContent,
    isActive: isScheduledElementActive,
    parseLocalDate: parseLocalDate
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
