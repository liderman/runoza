import { createHash } from "node:crypto";
import { ExecutionError, type CommandResult, type Executor } from "./index.ts";
export interface WorkspaceEntry {
  name: string;
  kind: "file" | "directory" | "link" | "other";
  size: number;
}
export interface FileWindow {
  byteOffset?: number;
  offset?: number;
  startLine?: number;
  max: number;
}
export interface WorkspaceFile {
  chunk?: { size: number; version: string };
  window?: {
    size: number;
    chars: number;
    offset: number;
    firstLine: number;
    totalLines: number;
  };
  content: string | null;
  base64: string;
  sha256: string;
}
export function workspacePath(path: string, root = false) {
  if (
    typeof path !== "string" ||
    path.length > 512 ||
    path.includes("\0") ||
    path.startsWith("/") ||
    (!path && !root) ||
    path.split("/").some((p) => p === "." || p === ".." || (!p && path !== ""))
  )
    throw new ExecutionError("FILE_PATH");
  return path;
}
// Both text writes and resource installation lock the opened workspace directory.
// This serializes cooperating Runóza writers, not arbitrary external editors.
export function atomicWriteScript() {
  return String.raw`import os,hashlib,stat,fcntl,uuid
committed=False;commit_started=False
def atomic_write(root,parts,data,expected,append=False,max_size=None,splice=None):
 global committed,commit_started
 fcntl.flock(root,fcntl.LOCK_EX)
 fd=os.dup(root);stage=None
 try:
  for part in parts[:-1]:
   try:n=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
   except FileNotFoundError:raise ValueError('FILE_PATH')
   os.close(fd);fd=n
  output=hashlib.sha256()
  def emit(f,b):
   output.update(b)
   while b:
    n=os.write(f,b);assert n>0
    b=b[n:]
  def current(dest=None):
   if expected is None:
    try: os.stat(parts[-1],dir_fd=fd,follow_symlinks=False)
    except FileNotFoundError: return 0o600,None
    raise ValueError('FILE_CONFLICT')
   try:f=os.open(parts[-1],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd)
   except FileNotFoundError:raise ValueError('FILE_CONFLICT')
   try:
    info=os.fstat(f);assert stat.S_ISREG(info.st_mode) and (max_size is None or info.st_size<=max_size),'FILE_SIZE'
    h=hashlib.sha256();left=info.st_size
    if splice and dest is not None:
     import codecs
     decoder=codecs.getincrementaldecoder('utf-8')()
     start=splice['offset'];end=start+splice['deleteCount']
     pos=0;inserted=False
     assert start>=0 and end>=start and not append,'FILE_RANGE'
    while left:
     chunk=os.read(f,min(65536,left));assert chunk,'FILE_CONFLICT'
     h.update(chunk);left-=len(chunk)
     if dest is None:continue
     if not splice:emit(dest,chunk);continue
     try:
      text=decoder.decode(chunk,final=not left)
      if pos==0 and text.startswith('\ufeff'):
       emit(dest,b'\xef\xbb\xbf');text=text[1:]
      assert '\x00' not in text,'FILE_RANGE'
      units=text.encode('utf-16-le')
      if pos<start:emit(dest,units[:(start-pos)*2].decode('utf-16-le').encode())
      if not inserted and start<=pos+len(units)//2:
       emit(dest,data);inserted=True
      emit(dest,units[max(0,end-pos)*2:].decode('utf-16-le').encode())
      pos+=len(units)//2
     except UnicodeError:raise ValueError('FILE_RANGE')
    if splice and dest is not None:
     assert end<=pos,'FILE_RANGE'
     if not inserted:emit(dest,data)
    assert not os.read(f,1) and h.hexdigest()==expected,'FILE_CONFLICT'
    return stat.S_IMODE(info.st_mode),(info.st_dev,info.st_ino,info.st_mtime_ns,info.st_size,info.st_mode)
   finally: os.close(f)
  assert max_size is None or len(data)<=max_size,'FILE_SIZE'
  stage='.runoza-write-'+str(uuid.uuid4())
  f=os.open(stage,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=fd)
  try:
   assert not splice or expected is not None,'FILE_RANGE'
   mode,revision=current(f if append or splice else None)
   assert max_size is None or os.fstat(f).st_size+len(data)<=max_size,'FILE_SIZE'
   if not splice:emit(f,data)
   os.fchmod(f,mode);os.fsync(f)
  finally: os.close(f)
  assert current()[1]==revision,'FILE_CONFLICT'
  # Recheck the opened directory chain before committing. Descriptor-relative
  # operations never follow a substituted symlink; external writers remain outside the lock.
  check=os.dup(root)
  try:
   for part in parts[:-1]:
    n=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=check);os.close(check);check=n
   actual=os.fstat(check);original=os.fstat(fd)
   assert (actual.st_dev,actual.st_ino)==(original.st_dev,original.st_ino),'FILE_CONFLICT'
  finally: os.close(check)
  commit_started=True
  if expected is None:
   try: os.link(stage,parts[-1],src_dir_fd=fd,dst_dir_fd=fd,follow_symlinks=False)
   except FileExistsError:
    commit_started=False
    raise
  else: os.replace(stage,parts[-1],src_dir_fd=fd,dst_dir_fd=fd)
  committed=True
  return output.hexdigest()
 finally:
  if stage:
   try: os.unlink(stage,dir_fd=fd)
   except OSError: pass
  os.close(fd);fcntl.flock(root,fcntl.LOCK_UN)
`;
}
const script =
  atomicWriteScript() +
  String.raw`
import sys,json,base64
p=json.loads(base64.b64decode(sys.argv[1]));op=p['op'];parts=p['path'].split('/') if p['path'] else []
if 'conversation' in p:
 import tempfile,re
 assert re.fullmatch('[a-f0-9-]{36}',p['conversation']),'FILE_PATH'
 p['root']=os.path.join(tempfile.gettempdir(),'runoza-'+p['conversation'])
 try:os.mkdir(p['root'],0o700)
 except FileExistsError:pass
root=os.open(p['root'],os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW);fd=os.dup(root)
if 'conversation' in p:
 st=os.fstat(root);assert st.st_uid==os.geteuid() and not (st.st_mode&0o077),'FILE_PATH'
 if op=='temp':
  print(json.dumps(p['root']));os.close(fd);os.close(root);sys.exit()

try:
 if 'conversation' in p and (op=='mkdir' or (op=='write' and p['expectedHash'] is None)):
  # Only the private scratch root may grow implicit directories. Open each
  # component relative to a verified directory without following links.
  for part in (parts if op=='mkdir' else parts[:-1]):
   assert part and part not in ('.','..'),'FILE_PATH'
   try:os.mkdir(part,0o700,dir_fd=fd)
   except FileExistsError:pass
   n=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd);os.close(fd);fd=n
 if op=='mkdir' and 'conversation' in p:print('{}')
 elif op=='contains':
  def contains(rel):
   bits=rel.split('/')
   if any(x in ('','.','..') for x in bits):return False
   parent=os.dup(root)
   try:
    for bit in bits[:-1]:
     child=os.open(bit,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=parent)
     os.close(parent);parent=child
    try:return not stat.S_ISLNK(os.stat(bits[-1],dir_fd=parent,follow_symlinks=False).st_mode)
    except FileNotFoundError:return True
   except OSError:return False
   finally:os.close(parent)
  print(json.dumps([contains(rel) for rel in p['paths']]))
 elif op=='search':
  import re,codecs,fnmatch
  a=p['search'];query=a['query'];start=p['path'];queue=[start];used=skipped=0
  result=dict(matches=[],truncated=False,scannedBytes=0,scannedFiles=0,unreadable=0)
  private=re.compile(r'^(\.env(\..*)?|\.ssh|\.aws|\.git|\.agents|\.codex|\.claude|\.runoza|secrets?|credentials?)$',re.I)
  protected=re.compile(r'^(AGENTS\.md|CLAUDE\.md|QWEN\.md|SKILL\.md|package\.json|Makefile|Dockerfile|node_modules|id_rsa|id_ed25519|.*\.(pem|p12|pfx|key|kdbx))$',re.I)
  def allowed(name):
   return not (not name or name in ('.','..','node_modules','dist','build') or name.startswith('.runoza-') or private.match(name) or re.search(r'[\\:\x00-\x1f\x7f\ud800-\udfff]',name) or (a['trustedOnly'] and (name.startswith('.') or protected.match(name))))
  before=a.get('before',0);after=a.get('after',0)
  assert all(type(n)==int and 0<=n<=100 for n in (before,after)),'FILE_SEARCH_INPUT'
  # Keep a bounded lookbehind and enough lookahead to finish the context
  # even when a match or its neighbours straddle UTF-8 transport chunks.
  radius=max(100,(a['pageChars']-len(query)-512)//2);context=before or after
  pre=radius if context else 100;post=radius if context else 500
  def scanfile(f,path):
   global used,skipped
   info=os.fstat(f)
   if not stat.S_ISREG(info.st_mode):return
   if 'conversation' in p and info.st_nlink!=1:raise ValueError('FILE_PATH')
   h=hashlib.sha256();decoder=codecs.getincrementaldecoder('utf-8-sig')()
   pending=[];line=1;source='';cursor=0;found=False;extra=removed=0;more=False
   result['scannedBytes']+=info.st_size
   left=info.st_size
   while left:
    b=os.read(f,min(left,65536))
    if not b:raise ValueError('FILE_CONFLICT')
    left-=len(b);h.update(b)
    text=decoder.decode(b,final=not left)
    if '\x00' in text:return
    if more:continue
    source+=text
    stop=len(source) if not left else len(source)-post-len(query)
    if stop<=cursor:continue
    at=source.find(query,cursor)
    while 0<=at<stop:
     breaks=source.count('\n',cursor,at);line+=breaks
     if breaks:found=False
     if not found:
      if skipped+removed<a['offset']:removed+=1
      else:
       end=at+len(query)
       prev=source[max(0,at-pre):at].split('\n');nxt=source[end:end+post].split('\n')
       if not left and end+post>=len(source) and len(nxt)>1 and not nxt[-1]:nxt.pop()
       head='\n'.join(prev[-before-1:]);tail='\n'.join(nxt[:after+1])
       value=head+query+tail
       if not context:value=value[:max(500,len(head)+len(query))]
       hit=dict(path=path,line=line,text=value,sha256='0'*64)
       if context:hit.update(startLine=line-min(before,len(prev)-1),endLine=line+min(after,len(nxt)-1))
       if (at>pre and len(prev)<=before+1) or ((end+post<len(source) or left) and len(nxt)<=after+1) or len(value)<len(head)+len(query)+len(tail):hit['clipped']=True
       cost=len(json.dumps(hit,ensure_ascii=False).encode())+32
       if len(result['matches'])+len(pending)>=a['limit'] or ((pending or result['matches']) and used+extra+cost>a['pageChars']):
        more=True;break
       pending.append(hit);extra+=cost
      found=True
     cursor=at
     newline=source.find('\n',at,stop)
     if newline<0:break
     at=source.find(query,newline+1)
    breaks=source.count('\n',cursor,stop);line+=breaks
    if breaks:found=False
    drop=max(0,stop-pre-1);source=source[drop:];cursor=stop-drop
   if os.fstat(f).st_mtime_ns!=info.st_mtime_ns:raise ValueError('FILE_CONFLICT')
   for hit in pending:hit['sha256']=h.hexdigest()
   result['scannedFiles']+=1;result['matches'].extend(pending)
   result['truncated']=more;used+=extra;skipped+=removed
  for directory in queue:
   if result['truncated']:break
   d=os.dup(root)
   try:
    segments=directory.split('/') if directory else []
    for index,part in enumerate(segments):
     assert allowed(part),'FILE_PATH'
     if directory==start and index==len(segments)-1:
      info=os.stat(part,dir_fd=d,follow_symlinks=False)
      if not stat.S_ISDIR(info.st_mode):
       if not stat.S_ISREG(info.st_mode):result['unreadable']+=1
       elif fnmatch.fnmatchcase(part,a['glob']):
        f=os.open(part,os.O_RDONLY|os.O_NONBLOCK|os.O_NOFOLLOW,dir_fd=d)
        try:scanfile(f,start)
        except UnicodeDecodeError:pass
        except ValueError:result['unreadable']+=1
        finally:os.close(f)
       break
     n=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=d);os.close(d);d=n
    else:
     for name in sorted(os.listdir(d)):
      if result['truncated']:break
      if not allowed(name):continue
      path=directory+'/'+name if directory else name
      if len(path)>512:result['unreadable']+=1;continue
      try:
       st=os.stat(name,dir_fd=d,follow_symlinks=False)
       if stat.S_ISDIR(st.st_mode):queue.append(path)
       elif stat.S_ISREG(st.st_mode) and fnmatch.fnmatchcase(path[len(start)+1:] if start else path,a['glob']):
        f=os.open(name,os.O_RDONLY|os.O_NONBLOCK|os.O_NOFOLLOW,dir_fd=d)
        try:scanfile(f,path)
        finally:os.close(f)
      except UnicodeDecodeError:pass
      except (ValueError,OSError):result['unreadable']+=1
   except OSError:result['unreadable']+=1
   finally:os.close(d)
  print(json.dumps(result,ensure_ascii=False))
 elif op=='install':
  data=base64.b64decode(p['chunk'],validate=True)
  assert len(data)<=10485760,'FILE_SIZE'
  assert hashlib.sha256(data).hexdigest()==p['sha256'],'FILE_CONFLICT'
  print(json.dumps(dict(sha256=atomic_write(root,parts,data,p['expectedHash'],max_size=10485760))))
 elif op=='write':
  data=base64.b64decode(p['chunk'],validate=True);assert len(data)<=60000,'FILE_SIZE'
  print(json.dumps(dict(sha256=atomic_write(root,parts,data,p['expectedHash'],p.get('append',False),splice=p.get('splice')))))
 else:
  for part in (parts if op=='list' else parts[:-1]):
   n=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd);os.close(fd);fd=n
  if op=='list':
   items=[]
   entries=sorted(os.scandir(fd),key=lambda e:e.name)
   if 'offset' in p:
    start=p['offset'];entries=entries[start:start+500]
   elif len(entries)>500:raise ValueError('FILE_LIST_LIMIT')
   for e in entries:
    s=e.stat(follow_symlinks=False);kind='link' if stat.S_ISLNK(s.st_mode) else 'directory' if stat.S_ISDIR(s.st_mode) else 'file' if stat.S_ISREG(s.st_mode) else 'other'
    items.append(dict(name=e.name,kind=kind,size=s.st_size))
   print(json.dumps(items if 'offset' in p else sorted(items,key=lambda e:(e['kind']!='directory',e['name']))))
  elif op=='delete' and 'conversation' in p:
   st=os.stat(parts[-1],dir_fd=fd,follow_symlinks=False)
   if stat.S_ISDIR(st.st_mode):os.rmdir(parts[-1],dir_fd=fd)
   else:
    assert stat.S_ISREG(st.st_mode),'FILE_PATH'
    os.unlink(parts[-1],dir_fd=fd)
   print('{}')
  elif op=='mkdir':
   os.mkdir(parts[-1],0o700,dir_fd=fd);print('{}')
  else:
   f=os.open(parts[-1],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd)
   try:
    info=os.fstat(f);assert stat.S_ISREG(info.st_mode),'FILE_UNAVAILABLE'
    if 'conversation' in p:assert info.st_nlink==1,'FILE_PATH'
    if 'byteOffset' in (p.get('window') or {}):
     start=p['window']['byteOffset']; assert isinstance(start,int) and 0<=start<=info.st_size,'FILE_RANGE'
     def stamp(i):return '%s:%s:%s:%s:%s'%(i.st_dev,i.st_ino,i.st_size,i.st_mtime_ns,i.st_ctime_ns)
     data=os.pread(f,min(1048576,info.st_size-start),start)
     assert len(data)==min(1048576,info.st_size-start) and stamp(info)==stamp(os.fstat(f)),'FILE_CONFLICT'
     print(json.dumps(dict(base64=base64.b64encode(data).decode(),content=None,sha256='',chunk=dict(size=info.st_size,version=stamp(info)))))
    elif info.st_size<=1048576:
     old=os.read(f,1048577);assert len(old)==info.st_size,'FILE_CONFLICT'
     print(json.dumps(dict(base64=base64.b64encode(old).decode(),sha256=hashlib.sha256(old).hexdigest())))
    else:
     import codecs
     w=p.get('window');assert w and 0<=w['max']<=100000,'FILE_SIZE'
     decoder=codecs.getincrementaldecoder('utf-8-sig')()
     h=hashlib.sha256();left=info.st_size;binary=False;page=bytearray()
     offset=w.get('offset',0);wanted=w.get('startLine',1);chars=0;line=1;first=1;newline=False
     while left:
      block=os.read(f,min(65536,left));assert block,'FILE_CONFLICT'
      h.update(block);left-=len(block)
      if binary or not w['max']: continue
      try: t=decoder.decode(block,final=not left)
      except UnicodeError: binary=True;continue
      if '\x00' in t: binary=True;continue
      lines=t.count('\n')
      if line<wanted<=line+lines:
       pos=0
       for _ in range(wanted-line):pos=t.index('\n',pos)+1
       offset=chars+len(t[:pos].encode('utf-16-le'))//2
      b=t.encode('utf-16-le')
      if line+lines>=wanted and len(page)<(w['max']+2)*2:
       start=max(0,offset-chars)*2
       if start<len(b):
        if not page:
         try:first=line+b[:start].decode('utf-16-le').count('\n')
         except UnicodeError:raise ValueError('FILE_RANGE')
        page.extend(b[start:start+(w['max']+2)*2-len(page)])
      chars+=len(b)//2;line+=lines
      if t:newline=t.endswith('\n')
     assert not os.read(f,1),'FILE_CONFLICT'
     total=max(1,line-int(newline))
     assert binary or (offset<=chars and wanted<=total),'FILE_RANGE'
     if page and 0xd8<=page[-1]<=0xdb:del page[-2:]
     print(json.dumps(dict(base64='',content=None if binary else page.decode('utf-16-le'),sha256=h.hexdigest(),window=dict(size=info.st_size,chars=chars,offset=offset,firstLine=first if page else total,totalLines=total))))
   finally: os.close(f)
except BaseException:
 print('RUNOZA_FILE_OUTCOME_UNKNOWN' if committed or commit_started else 'RUNOZA_FILE_PRECOMMIT_FAILURE',file=sys.stderr)
 raise
finally: os.close(fd);os.close(root)
`;
const code = Buffer.from(script).toString("base64");
export async function fileOperation<T>(
  executor: Executor,
  op: string,
  path: string,
  args: Record<string, unknown>,
  signal: AbortSignal,
): Promise<T> {
  workspacePath(
    path,
    op === "contains" || op === "list" || op === "temp" || op === "search",
  );
  // Bound argv even when the fragment contains many escaped control bytes.
  if (op === "write" && typeof args.content === "string") {
    const { content, ...other } = args;
    if (Buffer.byteLength(content) > 60000)
      throw new ExecutionError("FILE_CHUNK_SIZE");
    args = { ...other, chunk: Buffer.from(content).toString("base64") };
  }
  const payload = Buffer.from(
    JSON.stringify({
      op,
      path,
      ...args,
      root: executor.workspaceRoot ?? "/tmp/workspace",
    }),
  ).toString("base64");
  const r =
    (await executor.fileSession?.run(code, payload, signal)) ??
    (await executor.execute(
      `python3 -c 'import base64;exec(base64.b64decode("${code}"))' ${payload}`,
      signal,
      async () => {},
    ));
  return decodeOperation<T>(op, r);
}

export async function installInSession(
  executor: Executor,
  root: string,
  path: string,
  bytes: Buffer,
  expectedHash: string | null,
  signal: AbortSignal,
) {
  if (!executor.fileSession) return false;
  workspacePath(path);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const payload = Buffer.from(
    JSON.stringify({
      op: "install",
      root,
      path,
      expectedHash,
      sha256,
      chunk: bytes.toString("base64"),
    }),
  ).toString("base64");
  const result = await executor.fileSession.run(code, payload, signal);
  // Only unavailable before dispatch may use the legacy transport.
  if (!result) return false;
  if (decodeOperation<{ sha256: string }>("install", result)?.sha256 !== sha256)
    throw new ExecutionError("EXECUTION_UNKNOWN");
  return true;
}

function decodeOperation<T>(op: string, r: CommandResult): T {
  const write = op === "write" || op === "install";
  if (r.exitCode !== 0)
    throw new ExecutionError(
      r.output.includes("RUNOZA_FILE_OUTCOME_UNKNOWN") ||
      (write && !r.output.includes("RUNOZA_FILE_PRECOMMIT_FAILURE"))
        ? "EXECUTION_UNKNOWN"
        : r.output.includes("FILE_CONFLICT") ||
            r.output.includes("FileExistsError")
          ? "FILE_CONFLICT"
          : r.output.includes("FILE_PATH")
            ? "FILE_PATH"
            : r.output.includes("FILE_RANGE")
              ? "FILE_RANGE"
              : r.output.includes("FILE_SIZE")
                ? "FILE_SIZE"
                : "FILE_UNAVAILABLE",
    );
  try {
    const value = JSON.parse(r.output);
    if (op === "read" && !value.window && !value.chunk)
      value.content = decodeContent(Buffer.from(value.base64, "base64"));
    return value;
  } catch {
    throw new ExecutionError(write ? "EXECUTION_UNKNOWN" : "FILE_UNAVAILABLE");
  }
}

// The caller has already checked each path against the permission scope.
// Journal observations return hashes only. Search may read data under a
// separate explicit budget, rechecked after opening every file.
const sampleScript = String.raw`import os,sys,stat,hashlib,base64,json
p=json.loads(base64.b64decode(sys.argv[1]))
remaining=p['bytes']
samples=[]
root=os.open(p['root'],os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
try:
 for i,path in enumerate(p['paths']):
  fd=os.dup(root)
  try:
   parts=path.split('/')
   for part in parts[:-1]:
    child=os.open(part,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
    os.close(fd);fd=child
   child=os.open(parts[-1],os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK,dir_fd=fd)
   os.close(fd);fd=child
   info=os.fstat(fd)
   if not stat.S_ISREG(info.st_mode) or info.st_size>remaining: continue
   data=os.read(fd,info.st_size)
   remaining-=len(data)
   if len(data)==info.st_size and os.fstat(fd).st_size==info.st_size:
    samples.append([i,base64.b64encode(data).decode('ascii') if p['read'] else hashlib.sha256(data).hexdigest()])
  except OSError: pass
  finally: os.close(fd)
finally: os.close(root)
print(json.dumps(samples))
`;

async function sampleFiles(
  executor: Executor,
  paths: string[],
  signal: AbortSignal,
  bytes: number,
  read: boolean,
) {
  signal.throwIfAborted();
  if (paths.length > 20) throw new ExecutionError("FILE_LIST_LIMIT");
  if (!Number.isSafeInteger(bytes) || bytes < 0 || bytes > 1048576)
    throw new ExecutionError("FILE_SIZE");
  const valid = paths
    .filter((path) => path.length <= 512)
    .map((path) => workspacePath(path));
  const payload = Buffer.from(
    JSON.stringify({
      root: executor.workspaceRoot ?? "/tmp/workspace",
      paths: valid,
      bytes,
      read,
    }),
  ).toString("base64");
  const code = Buffer.from(sampleScript).toString("base64");
  const result = await executor.execute(
    `python3 -c 'import base64;exec(base64.b64decode("${code}"))' ${payload}`,
    signal,
    async () => {},
  );
  if (result.exitCode !== 0) return null;
  try {
    const samples: unknown = JSON.parse(result.output);
    if (!Array.isArray(samples) || samples.length > valid.length) return null;
    const samplesByPath = new Map<string, string>();
    for (const sample of samples) {
      if (
        !Array.isArray(sample) ||
        sample.length !== 2 ||
        !Number.isInteger(sample[0]) ||
        !valid[sample[0]] ||
        typeof sample[1] !== "string" ||
        samplesByPath.has(valid[sample[0]]!) ||
        (!read && !/^[a-f0-9]{64}$/.test(sample[1]))
      )
        return null;
      samplesByPath.set(valid[sample[0]]!, sample[1]);
    }
    return samplesByPath;
  } catch {
    return null;
  }
}

export function observeFileHashes(
  executor: Executor,
  paths: string[],
  signal: AbortSignal,
) {
  return sampleFiles(executor, paths, signal, 262144, false);
}

export async function readSearchFiles(
  executor: Executor,
  paths: string[],
  bytes: number,
  signal: AbortSignal,
) {
  const samples = await sampleFiles(executor, paths, signal, bytes, true);
  if (!samples) return null;
  const files = new Map<string, WorkspaceFile>();
  for (const [path, base64] of samples) {
    signal.throwIfAborted();
    const data = Buffer.from(base64, "base64");
    if (data.length > bytes || data.toString("base64") !== base64) return null;
    bytes -= data.length;
    files.set(path, {
      base64,
      content: decodeContent(data),
      sha256: createHash("sha256").update(data).digest("hex"),
    });
  }
  return files;
}

export function decodeContent(data: Buffer) {
  try {
    const content = new TextDecoder("utf-8", { fatal: true }).decode(data);
    return content.includes("\0") ? null : content;
  } catch {
    return null;
  }
}
