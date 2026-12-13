// Disposable cross-process target. No IPC, external sites, or user profile.
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "runoza-nav-"));
app.setPath("userData", profile);
app.enableSandbox();
app.on("quit", () => fs.rmSync(profile, { recursive: true, force: true }));
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 600,
    height: 460,
    webPreferences: { sandbox: true, contextIsolation: true },
  });
  win.webContents.setAudioMuted(true);
  await win.loadURL(
    "data:text/html;charset=utf-8," +
      encodeURIComponent(`<!doctype html>
<title>Runoza navigation fixture</title><style>body{padding:42px;font:18px system-ui} [role=button],button{padding:10px} [role=button]{border:1px solid grey}</style>
${'<div role="group">'.repeat(46)}nested${"</div>".repeat(46)}<div id="row" role="button" aria-roledescription="sortable" tabindex="0" aria-selected="false" aria-label="OpenAI">OpenAI</div>
<div role=tooltip hidden>OpenAI</div><section></section><aside></aside>
<script>
const row=document.querySelector('#row'),tip=document.querySelector('[role=tooltip]');
for(const type of ['pointerdown','mousedown','mouseup','click','keydown','focus'])document.addEventListener(type,e=>console.log('event '+type+' '+e.target.tagName),true);
row.onmouseenter=()=>tip.hidden=false;
row.onmouseleave=()=>tip.hidden=true;
row.onclick=()=>setTimeout(()=>{
 row.setAttribute('aria-selected','true');
 document.querySelector('section').innerHTML='<button>Add model</button><button aria-haspopup="listbox" aria-expanded="false" id="choose">Choose model</button>';
 document.querySelector('#choose').onclick=e=>{
 e.target.setAttribute('aria-expanded','true');
 document.querySelector('aside').innerHTML='<input type=search aria-label="Search models"><div role=listbox aria-label="Models"><div role=option>Example</div></div>';
 }
},250);
</script>`),
  );
  win.webContents.on("console-message", (details) => {
    if (/^event [a-z]+ [A-Z]+$/.test(details.message))
      console.log(details.message);
  });
  win.webContents.setBackgroundThrottling(false);
  app.setAccessibilitySupportEnabled(true);
  win.show();
  setTimeout(() => app.quit(), 90000);
});
