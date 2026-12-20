// TEMPORARY password gate for the center-only pages. This is a deterrent, not security:
// the pages and this hash are still public files, and anyone who reads the page source can
// get around it. Real protection comes later (Cloudflare Access).
//
// publish_public_site.py adds <script src="/VisualRobotics/brand/gate.js"> to every page that is
// not on its PUBLIC_PAGES list. To change the password, compute
//   python3 -c "import hashlib;print(hashlib.sha256(b'icode-gate-v1:NEWPASSWORD').hexdigest())"
// and paste the result into HASH below.
(function () {
  var HASH = "64c64d38feaa9a2a531c90db34bc429612d48108fc34a94e8dd18253f9ec6c33";
  var KEY = "icode-gate-ok";
  try { if (localStorage.getItem(KEY) === HASH) return; } catch (e) {}

  var hide = document.createElement("style");
  hide.textContent = "html{visibility:hidden!important}";
  document.documentElement.appendChild(hide);

  function sha256(text) {
    if (!(window.crypto && crypto.subtle)) return Promise.resolve("");
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ("0" + b.toString(16)).slice(-2);
      }).join("");
    });
  }

  function show() {
    var box = document.createElement("div");
    box.style.cssText = "visibility:visible;position:fixed;inset:0;z-index:2147483647;background:#f4f7fc;display:grid;place-items:center;font-family:Roboto,system-ui,sans-serif;color:#17304f";
    box.innerHTML =
      '<form style="background:#fff;border:2px solid #d3deee;border-radius:18px;padding:26px;max-width:340px;width:90%;text-align:center">' +
      '<h1 style="margin:0 0 6px;font-size:1.4rem">iCode center pages</h1>' +
      '<p style="margin:0 0 14px;color:#56697f">These pages are for iCode students and staff. Enter the center password to continue.</p>' +
      '<input type="password" autocomplete="current-password" aria-label="Password" style="width:100%;padding:10px;font-size:1rem;border:2px solid #d3deee;border-radius:10px;box-sizing:border-box">' +
      '<p class="err" style="color:#c0392b;min-height:1.2em;margin:8px 0"></p>' +
      '<button type="submit" style="background:#196bd0;color:#fff;border:0;border-radius:10px;padding:10px 22px;font-size:1rem;font-weight:700;cursor:pointer">Open</button>' +
      '<p style="margin:14px 0 0"><a href="/VisualRobotics/" style="color:#196bd0">Back to the free games</a></p></form>';
    document.documentElement.appendChild(box);
    var form = box.querySelector("form"), input = box.querySelector("input"), err = box.querySelector(".err");
    input.focus();
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      sha256("icode-gate-v1:" + input.value).then(function (h) {
        if (h === HASH) {
          try { localStorage.setItem(KEY, HASH); } catch (e) {}
          box.remove();
          hide.remove();
        } else {
          err.textContent = "That password is not right.";
          input.select();
        }
      });
    });
  }

  if (document.body) show(); else document.addEventListener("DOMContentLoaded", show);
})();
