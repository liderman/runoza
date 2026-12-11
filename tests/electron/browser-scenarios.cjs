const pages = {
  "/qa-search": `
    <h1>Archive search</h1>
    <form><label for="query">Search query</label>
      <input id="query" required><button>Search archive</button></form>
    <output id="result">Ready to search</output>
    <script>
      document.querySelector("form").addEventListener("submit", async (event) => {
        event.preventDefault();
        const query = document.querySelector("#query").value;
        document.querySelector("#result").textContent = "Searching…";
        history.pushState(null, "", "/qa-search?query=" + encodeURIComponent(query));
        const response = await fetch("/qa-data?query=" + encodeURIComponent(query));
        document.querySelector("#result").textContent = await response.text();
        const button = document.createElement("button");
        button.textContent = "Open archive record";
        button.onclick = () => document.querySelector("#result").textContent += " · Record opened";
        document.body.append(button);
      });
    </script>`,
  "/qa-loading": `
    <h1>Loading state</h1>
    <output id="result">Fetching archive records</output>
    <button>Start loading</button>
    <script>
      document.querySelector("button").onclick = async () => {
        await fetch("/qa-data?query=Atlas");
        document.querySelector("#result").textContent = "Archive ready";
      };
    </script>`,
  "/qa-many-controls":
    "<h1>Crowded archive</h1>" +
    "<button>Another record</button>".repeat(115) +
    `<button onclick="this.textContent='Record opened'">Open the last record</button>`,
  "/qa-keyboard": `
    <h1>Keyboard notes</h1>
    <label for="note">Note body</label><textarea id="note">Draft to replace</textarea>
    <p>Use Control+Enter to check the note.</p><output id="result">Draft</output>
    <script>
      document.querySelector("#note").addEventListener("keydown", (event) => {
        if (event.ctrlKey && event.key === "Enter") {
          event.preventDefault();
          document.querySelector("#result").textContent = "Note checked: " + event.target.value;
        }
      });
    </script>`,
  "/qa-scroll": `
    <h1>Catalog</h1>
    <section role="region" aria-label="Catalog results" style="border:1px solid;overflow:auto;height:180px">
      <p>Scroll within the catalog results.</p>
      <div style="height:600px"></div>
      <output id="result">More records further down</output>
    </section>
    <script>
      document.querySelector("section").addEventListener("scroll", (event) => {
        if (event.target.scrollTop >= 300)
          document.querySelector("#result").textContent = "Catalog page loaded: 62 records";
      });
    </script>`,
  "/qa-board": `
    <h1>Review board</h1>
    <div style="display:flex;gap:12px">
      <div style="width:155px;height:80px;border:1px solid;padding:5px">
        <button draggable="true" aria-label="Atlas card">Atlas</button>
      </div>
      <section role="region" aria-label="Reviewed column" style="width:155px;height:80px;border:1px solid;padding:5px">Reviewed</section>
    </div>
    <output id="result">No card moved</output>
    <script>
      const card = document.querySelector("button");
      const reviewed = document.querySelector("section");
      card.addEventListener("dragstart", (event) => event.dataTransfer.setData("text/plain", "atlas"));
      reviewed.addEventListener("dragover", (event) => event.preventDefault());
      reviewed.addEventListener("drop", (event) => {
        event.preventDefault();
        if (event.dataTransfer.getData("text/plain") === "atlas") {
          reviewed.append(card);
          document.querySelector("#result").textContent = "Atlas moved to Reviewed";
        }
      });
    </script>`,
  "/qa-pointer": `
    <h1>Pointer gestures</h1>
    <div style="display:flex;gap:12px">
      <button style="width:130px;height:60px;touch-action:none">Pointer handle</button>
      <section role="region" aria-label="Gesture destination" style="width:155px;height:60px;border:1px solid">Destination</section>
    </div>
    <output id="result">Gesture pending</output>
    <script>
      const handle = document.querySelector("button");
      const destination = document.querySelector("section");
      let moved = false;
      handle.addEventListener("pointerdown", (event) => {
        moved = false;
        handle.setPointerCapture(event.pointerId);
      });
      handle.addEventListener("pointermove", (event) => { if (event.buttons) moved = true; });
      handle.addEventListener("pointerup", (event) => {
        if (moved && destination.contains(document.elementFromPoint(event.clientX, event.clientY)))
          document.querySelector("#result").textContent = "Pointer gesture completed";
      });
    </script>`,
};

function browserScenario(request, response) {
  const url = new URL(request.url, "http://127.0.0.1");
  if (url.pathname === "/qa-data") {
    setTimeout(() => {
      response.writeHead(200, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      response.end(
        "Archive result for " + url.searchParams.get("query") + ": 42 entries",
      );
    }, 750);
    return true;
  }
  if (!Object.hasOwn(pages, url.pathname)) return false;
  response.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(
    '<!doctype html><meta charset="utf-8"><title>Runóza browser fixture</title>' +
      pages[url.pathname],
  );
  return true;
}

module.exports = { browserScenario };
