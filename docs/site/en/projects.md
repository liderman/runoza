---
title: Projects, files and search
---

Start outside a project for a private chat. A project with a people icon is shared with members of your organization. There are no public chat links.

## Move or share a chat

Open the chat’s **… → Move or share chat** menu. Choose a project and review its members, or create a project here and enter each colleague’s sign-in email and role. Choose a personal conversation to take it out of a project. You must own the conversation and the projects involved.

Confirm only after checking all branches. The destination controls access to the full history, [widget discussions](guide:widgets/) and chat workspace. Previous participants without access to the destination lose access. Previously copied data stays with them. Library files stay in their original space. Attachments from there are unavailable in the new space, but replies may still contain quotes. Finish runs, clear pending requests, close terminals and disconnect any local folder or active schedule before moving.

## Set up a shared project

1. Select **Projects** in the sidebar. On the **Projects and files** page, select **Create project**. Give it a recognizable name of up to 160 characters, such as “2026 contracts”.
2. Optionally add up to 16,000 characters of instructions, such as “Cite the contract clause for each deadline. Say when a date is missing.” Leave this blank to add no project instructions. Owners and editors can change the name and instructions on the **Instructions** tab. Runs already started keep their original instructions. Changing instructions can pause the [queue](guide:chat/) for pending requests. Review the request and save it again.
3. Open **Members**, enter an existing organization member’s email, choose a role and select **Grant access**. This includes earlier conversations. Ask an [administrator to create an account](guide:team/) first if needed.
4. Start a chat from the project’s conversations tab or its group in the sidebar. Check the project name before sending.

| Role | Access |
| --- | --- |
| Viewer | Read conversations, view and download material |
| Editor | Also participate in chats and edit instructions, files, indexing and collections |
| Owner | Also manage access and delete the entire project |

An administrator needs project membership to see private material. To change a role, enter the same email, choose the new role and select **Grant access** again. Use **Remove access** in the member list to revoke access. Copies already downloaded remain with the recipient. Before editors run commands, review [project trust](guide:permissions/) and [whose account runs the shell](guide:workspace/).

## Choose how to share a file

| Goal | Action |
| --- | --- |
| Store a file or share a download | Choose **Files → Upload files**. A library upload alone does not include the contents in a prompt. |
| Send a specific text or image | Open **+ → Attachments**. Choose project files in a project chat or personal files in a private chat. Check the attachments beside your message. |
| Ask about a long document | For a PDF, use [project search](#verify-a-citation). A regular attachment does not extract the PDF text. The model receives the passages that match your search. |
| Process data with a script | Upload to the [workspace](guide:workspace/), which has separate storage. |

Personal files and each project list up to 200 recent uploads. Older files still count toward quotas. Library files must be nonempty and at most 64 MiB each. Each uploader has a quota of 1 GiB and 1,000 files including project files, stored revisions and unfinished uploads. When an agent stores a result file, the same thresholds are checked across the organization. Saving can therefore fail even with room left in your personal quota. If you hit the quota, delete unused files and allow time for storage cleanup.

For text preview and direct attachment, use UTF-8 without null characters, up to 1 MiB and 60,000 characters. Supported extensions are TXT, MD, CSV, JSON, JSONL, YAML, YML, XML, LOG, TS, TSX, JS, JSX, PY, GO, RS, JAVA, C, H, CPP, CSS, HTML, SQL and SH. A message accepts up to ten files. Combined text, filenames and metadata must fit within 60,000 characters. Split larger inputs across messages. [Image limits](guide:images/)

## Verify a citation

1. An organization administrator enables **Available features → Project document search**. Upload TXT, MD or a PDF with selectable text to the project. TXT and MD use the 1 MiB and 60,000-character preview limits. Run OCR on scans first.
2. Choose **Make searchable** from the file menu. For a PDF, wait for **Searchable in project**. If processing fails, choose **Retry indexing**. Split documents over 1,000 pages, one million extracted characters or 10,000 passages.
3. To narrow the scope, choose **Create collection**, enter a name up to 120 characters long and choose files. The picker shows ready TXT, MD and PDF files from the latest 200 project uploads. A collection can contain up to 1,000 files. Names must be unique within the project regardless of case. You can save an empty collection and fill it later. Open a collection by name to edit membership. Only indexed files appear in results. Collections narrow the search. All project members can still download files outside the selected collection.
4. In a project conversation, choose **+ → Search project files** and select all files or a collection. Ask “How much notice must we give the supplier before renewal? Cite the source.” Search applies to this message. Remove the search chip to cancel it before sending.
5. Search uses the first 64 words in your question, matches English and Russian terms and sends up to five matching passages to the model. Open a citation number. Verify the filename, PDF page and surrounding paragraphs. If nothing matches, check the collection and indexing status, then try the document’s exact wording.

Retrying uses the current index and current members of the selected collection. **Remove from project search** keeps the document. Deleting a collection keeps its files. Choose a valid scope again before searching.

## Before deletion

Deleting a conversation preserves independent library files. Deleting a file removes access to the original and may break citations. Existing replies can retain quotations. Deleting a project removes all its conversations and files for every member. Stop active responses and download what you need first. The [account export](guide:team/) lists files. Download their contents separately.

[Personal and project memory](guide:memory/)
