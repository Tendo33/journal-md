# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added
- The guide that opens after installing now has a step for asking an AI: pick the AI you use, ask once, and the step is ticked off. Before, it only taught saving. The popup, the page button and the preview also mention, five times at most and never after you have done it, that you can ask about one passage by selecting it.
- Ask about one passage from two more places. Open the popup while text is selected on the page and it asks about that passage; in the preview page, select text and click “Ask about this” next to it. “Ask about all” goes back. Formulas in the passage reach the AI as their source.
- Preview page: far fewer long formulas have to be slid sideways. Rows aligned at “=” that are wider than the page become lines that wrap, a factor or a sentence inside a formula can go on below, and the number beside a formula is no longer covered. Formulas that fit look as before, and exported notes do not change.
- Preview page: addresses in the references are quiet now. “https://doi.org/10.1016/…” was underlined in colour in every entry; now it is one small grey line without “https://”, very long ones end in “…”. It still opens with a click, shows in full when you point at it, and is copied whole. Long lists of affiliations or authors at the top are folded behind “Show all 10”, so the abstract is on the first screen. Exported notes do not change.
- Ask about one passage. Select text in an article, then “Ask AI” on the page button or “Ask AI about the selection” in the right-click menu. The AI gets the passage, its source, the whole section it stands in, the abstract and the references it cites, not the entire article. “Ask about all” goes back to the article.
- PDFs: every figure says where it stands, “**Figure 2** (PDF p. 7)”, as tables and formulas already did, so you and the AI know where to look. In the preview these pages are links that open the PDF right there. The note now also holds the address of the PDF it was read from.
- Preview page: “Smith et al., 2020” can be clicked too. In papers whose references have no numbers, the reference is found by its first author and year and opens right there. Exported notes do not change.
- PDFs: links laid over words keep working. Appendix downloads, model and code repositories, “online supplemental file” open from the note instead of being plain words.
- PDFs: references get the links the PDF carries. “[CrossRef]” and “[PubMed]” open the article, and a reference with no address printed ends with its DOI. Addresses that were set with gaps (“h t t ps : // d o i. org/…”) are whole again.
- Preview page: click “[12]” in the text to read that reference right there; Esc or a click elsewhere closes it. Works for footnotes, [1–3], raised numbers and (1, 2). Footnotes that are only an address or one word no longer vanish from the preview. Exported notes do not change.
- PDFs: “Author affiliations”, “Author details”, “ORCID iDs” and a few more statements at the end of BMJ and BMC papers are sections of their own, no longer the tail of the conclusion or of “Competing interests”. Exported notes of such PDFs gain these headings; the text is the same.
- Preview page: acknowledgements, funding, ethics and similar statements at the end of a paper share one row in the outline. One click leaves them all out; open the row to choose among them. “Main text only” no longer leaves out chapters such as Conclusions or Data collection that happen to stand under a statement, and recognises more kinds of statements.
- Preview page: references are easier to look up. Numbers stand in a column of their own, entries sit closer together, and the addresses printed in them open with a click. Short numbers in tables (“42 (36.8)”) stay on one line where there is room. Exported notes do not change.
- Text read from a PDF: fewer tables with their rows mixed up. Groups with their name halfway between the rows (“Gender”: Female, Male; before and after) used to be squeezed into one row, so a number no longer matched its name. Tables that stopped halfway are read to their end, a cell that goes on in the next line (“875/1307 vs.”, “0.41,”) stays one cell, and page footers no longer end up as table rows.
- Text read from a PDF: more of the section headings are found, so the outline is closer to the paper's own. Headings over two or three lines, numbered ones on the same line as their text (“2.2.1 …”, PLOS) and the statements after the text (author contributions, data availability; BMJ, MDPI) used to end up inside a paragraph. The statements no longer count as part of the conclusion.
- Preview page: one click keeps a single section. Point at a row in the outline and its length turns into “Only”; a second click brings everything back. Works for answers and list items too, and from the keyboard.
- Text read from a PDF: references keep their numbers (“[12] Li E, …”), so a citation in the text can be matched to its entry; they used to be a list without numbers. In lists sorted by name every reference is its own entry, where a whole column could end up as one paragraph (Wiley, Frontiers). Reference lists from BMJ journals are split the same way.
- Text read from a PDF: web addresses and DOIs are in one piece again, so they work as links in your notes and can be searched. Journals from BioMed Central, Wiley and others cut them up (“h t t ps : // d o i. org /1 0…”, “https:// doi. org”), or break them at the end of a line. A reference no longer loses part of its address when the next line starts with a number.
- Text read from a PDF: no stray space after a hyphen (“Model- based”, “COVID- 19”, “LDL- C”), in the text and in tables; “pre- and post-treatment” keeps its space. Where a word breaks at the end of a line, a hyphen that belongs to it stays more often: “peer-reviewed” no longer becomes “peerreviewed”.
- Text read from a PDF: headings that look alike get the same level, so “Methods and analysis” no longer sits under “Introduction”. A large heading in the right column no longer ends up inside a sentence of the left column, and a section title is no longer joined to the first subheading under it.
- Text read from a PDF: the parts of an abstract (Background, Methods, Results…) each start their own paragraph in journals from Wiley, Frontiers and BMJ, whose bold fonts were not recognised. On the first page of BMJ Open, the two columns beside the margin are read one after the other; they used to be mixed line by line, and some of the abstract was missing.
- Preview page: a table wider than the text uses the empty margin beside it, then slightly smaller type. One that still does not fit fades at the side where more columns wait, keeps its first column in view, and slides with the arrow keys. Before, the columns on the right were cut off without a sign.
- On the preview page a group that covers several columns is written once above them, as in the paper. The saved note keeps the full name in every column, for the AI.
- Tables in PDFs lose and mix up less. Columns on the right no longer fall out of a table that spans both columns of the page; a p value written once for several rows has its own column instead of sticking to the number beside it; cells marked with a box no longer squeeze the other columns into one cell; two-column tables of participants and quotes are tables. Running text below a table, or on the page after it, no longer ends up inside the table.
- Headings in PDFs are found more reliably. In papers with a long reference list the first line of every paragraph could become a heading; that is fixed. Numbered headings with a bar (“2.1 | Study Sites”, used by Wiley) are headings now, and so are the small sections after the text, such as data availability, ethics and supporting information, which used to run into the paragraph or the reference above them. A list of authors printed as large as the text stays out of the text.
- On the preview page, tables with merged cells are easier to read: lines no longer stop halfway or change shade, rows of one group stand together, and groups in the header are underlined.
- A table in a PDF that runs on to the next page is one table, with its header once. Before, the rows on the next page became loose text unless the page repeated the caption. Tables and figure captions placed after the references (an appendix without a heading) are kept; before, such tables were lost and their captions ended up in the last reference.
- References you can open on the publisher's page can be opened from the note: the DOI behind Springer Nature's “Article” button, PubMed addresses of the old form, and the links on titles at eLife (preprints, archived software). Before, such an entry ended without an address.
- A publisher address in a reference stays as it is when it holds the DOI (`https://link.springer.com/articles/10.1186/…`). Before, the DOI in the middle was replaced by a second address and the link did not open.
- Tables in a PDF are split into rows and columns by the lines the publisher drew, so tables with long texts in their cells, definition lists in two columns and tables with merged cells come out right. Counts such as `27 (22.9%)` under each other are separate rows; before, several of them could end up in one cell.
- Notes made from publisher XML (Europe PMC, PubMed Central) no longer lose: the second half of a table printed in several blocks (also on web pages and in Elsevier XML); the footnotes at the end of an article, such as funding, conflicts of interest, abbreviations and contributions; the names of theorems and proofs, and lists, tables and figures inside them; the titles and publishers of books in the reference list; the publisher's Highlights.
- More formulas display in KaTeX: function names as an index (`T_{\min}`), upright Greek letters, and a lone backslash, which used to swallow the rest of its paragraph.
- Citations in tables no longer show double brackets: `[38], [39]` instead of `[[38], [39]]`.
- Figures and supplementary files in notes made from Europe PMC full text link to the open copies PMC keeps on AWS, so they also show on networks that cannot reach ncbi.nlm.nih.gov. Articles with several versions (F1000Research, Wellcome Open Research) link to the files of the right version. Saving the images with the note still fetches them from PMC; no new permission.
- On Springer Nature pages, a figure without a number (an algorithm, a graphical abstract) links to the publisher's image, like the numbered ones.
- Reference lists read from publisher XML keep all initials (“Jankowsky JL”, not “Jankowsky J”) and name up to 20 authors instead of 6, as the publishers' own pages do. Frontiers references no longer have a space before every comma between authors, and MDPI references no longer carry “[Scilit]” buttons.
- Tables in a PDF whose cells run over several lines come out with one row per entry, also when names are centred in their row, when the first column wraps too, and when the last column holds long sentences. Before, a row fell apart into two or three, or the long column ended up in the text below the table.
- eLife notes read from the page list the source data files under the figures, with their links.
- Long figure captions on eLife are complete even when Europe PMC is down and the site does not hand out the page again (it may answer with a check page): “see more” is opened for the moment of reading and closed again.
- A question brings what it needs more often: papers of up to about 60,000 characters go along whole, a question of your own also brings data availability, funding and similar notes, the core idea of a paper whose headings are its findings brings those findings, and more Chinese words find their section in an English paper.
- Formulas in braces on Springer and BMC pages display in KaTeX: the column format `*{20}l` is written out.
- Text read out of a PDF keeps superscripts and subscripts: `R<sup>e</sup>`, `10<sup>−3</sup>` and `x<sub>i</sub>` instead of Re, 10−3 and xi, and footnote or reference numbers no longer stick to the word before them (`^` and `_` in displayed formulas). Words with the letters ff or fi stored under the font's own numbers are whole again (“effects”, not “e▯ects”). Tables in small type a little below their caption are no longer missed, headers run together over several columns are split, and sentences cut by figures or pages of tables are joined.
- On the preview page, a text without sections no longer says that the sections it needs get ticked.
- Pages with nothing to export no longer end at a dead end: a missing article links to its DOI and the site's home page, and the last line stops saying that the right-click menu can export it.
- On the preview page, the big button turns into “Copy again” once the AI site is open, and no longer opens another tab.
- Messages about a PDF that could not be read are one plain sentence instead of three parts joined by colons.
- Retracted articles are marked: the popup says so before you export and links the notice, and the note opens with a line about it (plus `status: retracted` in the properties; on PLOS the editors' reason comes along). It is recognised from the page, the article's XML or its Europe PMC record.
- When the site has no such page, the popup says so instead of offering to look for the full text.
- Text read out of a PDF now holds its tables as tables: they are rebuilt from where the words stand, sit under their caption and give their PDF page. Displayed formulas are kept in one piece and marked `[Formula, PDF p. N]`. Whole-page tables printed sideways, which used to be dropped without a word, are read too.
- Plainer words throughout: lengths are given in words instead of tokens, the steps say where to drag the PDF, “Re-read page and copy” and “Error details” say what they do, and a second copy explains its “(1)”. When the free copy was looked for but could not be used, the result says that the page had everything.
- After saving again, the popup gives the name the file really got, such as “Title (1).md”, and the button says beforehand that it makes another file.
- Asking about a PDF picks the right sections more often: author lists are no longer taken for headings, subheadings such as “3.3 fMRI-NF …” are recognised, references laid out below a two-column page stay under References with one line per reference, and an abstract without a heading counts as the abstract.
- On the preview page, the big button now brings what the text lacks by itself: with a question chosen it reads “Copy and open ChatGPT and the PDF” (or the images), so the PDF is no longer easy to miss. Going with the text only is one click in the message below.
- Text read out of a PDF keeps its shape: paragraphs start where the paper starts them and continue across pages, columns, figures and footnotes; bold subheadings are recognised again; hyphens that belong to a word (`pre-trained`, `state-of-the-art`) stay; a narrow sidebar on the first page no longer lands inside the abstract; bullets become lists; the appendix after the references is no longer swallowed by them.
- When something is missing, the preview page lists what to do with the PDF or the images, as the popup does. With a question chosen, one click copies it and opens the AI site together with them, and the offer stays after copying. In a question about several tabs, the steps name the paper whose PDF is meant.
- After a save that lost something, the button beside the result says whether another try can bring it: “Try again for the rest” when it can, “Save another copy” when it would only make a second file. The option “Obsidian properties” is now “Obsidian tags at top”, which says what it adds and where. “Tries the free public version first” is now “Prefers a free copy with better math”.
- After a question about several tabs, the popup says how many of them are incomplete, and the buttons for exporting, copying and picking parts say that they are about this tab only.
- “Save the PDF’s text” is now “Save PDF text only”, and the popup says beside it that it holds less than the export, or that it is for when no full text is found. “Convert PDF with …” says when to use it too.
- Click the icon on any PDF that is open in the browser, on whichever site: its text can be saved, copied, previewed or asked about. When the publisher sends a sign-in page instead of the PDF, or the free copy is on a university's site, the main button now opens that PDF; the question, the title and the authors are waiting there. A scan says so and leads to what can read it. No new permission. The PDF's text now follows the front matter style and tags from Settings.
- Plainer words in the popup and the page card. “Quick PDF parse” is now “Save the PDF’s text”, “Is it solid?” is “Is it reliable?”, Europe PMC is introduced as a free full-text library, and the source of the text is said only once. The images option says it is for exports only, and the page card names the question it is preparing.
- The popup shows a progress bar while it copies or asks, not only while it saves. When the pace is steady, the popup and the page also say about how long it will still take; when nobody can tell, they say nothing.
- The popup and the page now say before the AI site opens that pasting is up to you. When a PDF, a free full text or images go along, the steps are listed in order (paste, save the PDF, drag it in) together with what the file adds.
- Saving or copying from the page button now goes on when the page has no full text but a PDF can be read, the article's own or a free version. One click on the card takes its text, shows which page it is on, can be cancelled, and says where the text comes from. Only the popup could do this before.
- A question that did not get asked is still there when you come back: after closing the popup, signing in, reloading the page, or moving on from PubMed to the publisher's page. One click, or Enter for your own words, goes on with it. It is kept in memory only, for half an hour.
- The result card no longer covers the questions beside the round button.
- When something is missing from the text, you can act on it right there: read the page again for tables and formulas that were not fetched, or open the AI site together with the pictures of tables or the PDF.
- “Look now” and “Quick PDF parse” can be cancelled too, and the quick parse shows which page it is on. After a cancel no further page is read, no further request is sent and nothing is saved.
- Saving, copying and asking an AI can be cancelled while they run, in the popup and on the page. It stops at once, nothing is saved or copied, and you can start again straight away. Once the file is being written, or the browser is asking where to save it, there is no Cancel.
- Ask an AI from the page itself, without opening the popup. Point at the round button, then at “Ask AI”: the questions appear, and one click copies the question with the sections it needs and opens the AI site you chose. You can also type your own question. If the text is incomplete, the page says what is missing before opening anything. No new permission is needed. Where only the abstract is available, you are asked whether to go ahead with that.
- When tables are fetched from their own pages, the popup says how many have arrived, for example “Getting tables 3/8”.
- Articles open in other tabs of the window can be asked about together: tick one box in the popup, then choose a question such as “Compare” or “Conflicts?”. You get one text with every article numbered and named, holding only the sections the question needs. An article you can only see the abstract of comes along as an abstract, and the popup says so. One that could not be read is named, with the reason, before anything opens.
- The popup has questions to ask an AI. One click copies the question with the sections it needs and opens the AI site you chose (ChatGPT, Claude, Gemini, DeepSeek, Kimi, Doubao, or none). You paste and send; the extension puts nothing into that site. If the text is incomplete, the popup says what is missing before opening anything.
- The preview page has questions to ask an AI. Choose one or write your own: the sections it needs get ticked, and “Copy for AI” copies the question, those sections and a list of what was left out. Everything happens in the browser. Copying and saving without a question work as before.

### Changed
- The introduction and the short description now say what the extension does today: save a page, or take it to your AI with a question. The screenshots show the current interface.
- While a question is being prepared, the popup and the card on the page say which site opens next. Links that would close the popup and lose the question or copy are off until it is done. On the page only the card turns, not the round button as well.
- When the full text can’t be read, your question is no longer lost. Every way on finishes it: open the AI site together with the free full text or the PDF, or ask with the abstract. The text says the full text comes as a file.
- The popup says whether a free version was looked for. “Look again” shows only when the network failed.
- The preview page no longer strikes through what you left out. Open a left-out part to read it without ticking it, then include it with one click. The line at the top says what is picked and what the whole is, for example “52 of 86 parts · ~31k of ~53k tokens”. In English, the popup now says “View & pick parts” and “Save images”.
- When a page has only the abstract, or no text at all, the popup says so in a colored block above the export button, before you click anything, and says what will happen. “Look now” searches for a free full text without saving. Once one is found, the block says where it comes from.
- When no full text can be had, the popup and the card on the page say so, and offer a free version elsewhere directly if there is one. On a publisher's own page you are no longer told to open the publisher's page.
- Asking about several open tabs is said plainly: “Include 2 other tabs”, with a link that shows which ones before you tick anything. When there is only one, its title is shown.
- The popup is rearranged. Each question for an AI has its own line that says what you will get, and all of them fit without scrolling. Export options sit under the export button, and links you rarely need moved to the end.
- While something runs, it is shown on the button or question you clicked, and the popup says whether you may close it.
- “Compare”, “Which first?” and “Conflicts?” bring the sections the question is about. The introduction always comes along, and the results are no longer missing from a comparison. The fewer papers you ask about, the more of each one is included.
- PLOS articles use PLOS's own XML first, and Europe PMC only when that fails. Formulas and tables no longer depend on Europe PMC being up.
- A note saved without some of its formulas or tables is shown in the warning color, and says how many are missing.
- When everything was found on the page, the result no longer mentions that Europe PMC failed.

### Fixed
- Editors are no longer listed as authors (PLOS, PeerJ and others that name the role only on the group).
- MDPI: the letters of the panels stay in figure captions, and figures are no longer repeated at the end when the article has a single table.
- PLOS pages: the data availability, funding and competing interests statements are kept.
- Preview page: the message after copying, and the warning about missing content, no longer cover the top of the “Ask AI” panel.
- Preview page: formulas in the outline and the page title can be read, “1/√d_k” instead of “1dk”.
- Preview page: when a paper has two groups of statements at its end, each row in the outline says what it begins with. They had the same name.
- eLife: the button text “Request a detailed protocol” under every method is no longer saved as part of the article.
- PDFs: every reference ends the same way, with a full DOI address and the PMID. It was “[FREE Full text](…) [doi: 10.…] [Medline: 123](…)” or “[CrossRef](…) [PubMed](…)”, as printed, and a DOI printed as text could not be opened in most note apps. The last reference of MDPI papers no longer runs into the publisher's disclaimer, and references that start with “van den …” or an organisation stand on their own.
- Preview page: what stands between the title and the abstract is set to be looked up. Authors, affiliations, dates and remarks are smaller than the text, and conference, DOI and subject classes have a line each. Exported notes do not change.
- PDFs: the line with the words of a figure is short enough to read. The numbers along the axes, stray marks and words printed in every panel are left out; values on bars, counts in flow charts and years stay. Two thirds of its former length, and no word is lost.
- PDFs, preview: numbers in square brackets that are printed inside a figure (“KAN [2,10,1]”) are no longer taken for references.
- Preview page: formulas are set the way the paper sets them. The lines of a derivation stand under each other at their “=”; an arrow is as long as what is written on it, and the writing no longer runs into the next one; “−x” is no longer spaced like a subtraction; “log N” is not “logN”; two fractions side by side have two lines; frames, struck-out terms and the lines of an array are drawn. Exported notes do not change.
- Preview page: a table that holds only pictures is shown as a grid without lines; a click opens a picture in full size. Exported notes do not change.
- Preview page: formulas look as they do in the paper. Script, bold and blackboard letters (𝒞, 𝐏, ℝ) used to come out as plain italics, an arrow or equals sign with a label was missing, and the arrow of a vector stood left of its letter. Hats and bars no longer touch what they stand on. Exported notes do not change.
- Preview page: the bar shows the title as the note does, with italics and formulas instead of their source.
- Internal: the MathML converter is shared with arxiv-md now. Journal notes do not change.
- Internal: shared preview code updated (footnotes that contain a formula). Journal notes do not change.
- Text read from a PDF: in papers set in two columns, the last page (and the foot of the first) is read column by column even when it holds only a few lines, so references no longer mix with the publisher's note, nor the authors' addresses with the introduction. “Eÿcacy” and “diÿculty” are “Efficacy” and “difficulty” again.
- Text read from a PDF: in many MDPI papers every sentence around a figure came out twice, mixed together, because the figure carries hidden text of the draft. The hidden copy is left out now. Captions are whole: “FIGURE 1” stands with its caption (Frontiers), and a caption at the foot of a column no longer swallows the text of the next one.
- Text read from a PDF: words keep their own hyphen when the line breaks there (“expert-moderated”, “semi-urban”, “anti-inflammatory”). Papers that never cut words at the end of a line are recognised, and every hyphen there is kept.
- Formulas read from a PDF: the number of an equation, “(17)”, stands at its end, no longer between its lines where it read like a factor. On the preview page it stands at the right edge.
- Preview page: a formula longer than its line goes on below instead of being cut off at the right edge, both on a line of its own and inside a sentence; its number stays at the right. What still does not fit slides, and shows that it does.
- PDFs: accents stored apart from their letter are put back on it: “Sch¨olkopf” is “Schölkopf”, “Kami ´nski” is “Kamiński”, “w˜” is “w̃”. Author names can be searched and cited again, and formulas no longer have stray “˜” and “¯” in them.
- PDFs: fractions inside a sentence are read as fractions: “ω = <sup>ckM</sup><sub>H</sub>” is now “ω = ckM/H”, with brackets where they are needed. Bars only one letter wide, as in “1/2”, are read too, which also completes formulas on a line of their own (“η = η_{min} + 1/2 (…)”). A fraction with a part that cannot be placed is left as it was.
- PDFs: formulas are put together from where their symbols stand. Fraction bars, roots and the limits of sums are read from the page, so “Vi Qi = × 100 Si” is now “Qi = Vi/Si × 100”, and each equation has its own line. The preview page draws them as formulas. What cannot be placed is still written out as it is.
- PDFs: more formulas on a line of their own are recognised — set flush left, set with little indent, worded ones with a number (“Germination index (%) = … (4)”) — and the fraction parts, limits and equation number around them join the same “[Formula, PDF p. N]” line instead of standing in the text as tiny paragraphs. A tall bracket drawn in several pieces is written as one bracket.
- Preview page: an outline too long for one screen starts with the chapters; an arrow shows the subsections of one. A question opens the chapters it picked only part of. Long headings take two lines instead of being cut off. What is picked does not change.
- Preview page: in lists inside a table cell (“•”, “-”, “1.”, “(a)”), wrapped words stand below the first word instead of below the mark. Copied text and the exported note are not changed.
- Preview page: formulas right next to a letter or digit (“0.80$\pm0.005$”, “the $i$th”, “1.5e$-3$”) are shown as formulas; prices stay as they are. The exported note is not changed.
- Preview page: a reference without a link of its own (books, old papers) can be looked up on Google Scholar with one click, in the list and in the card that opens from the text. The exported note is not changed.
- Words no longer run together in notes from PubMed Central, Europe PMC and Springer: a funder links to its id, with grant numbers and recipients set apart; each statement under “Declarations” keeps its own heading; abbreviation tables become a list; list items inside a table cell get a line each.
- Preview page: notes below a table are set smaller, one lettered note to a line; so is the line with the words of a figure. The exported note is not changed.
- Preview page: a table gives long sentences more room and short words less, so rows are lower; tall rows start at the top, and a table with very long cells may use the empty margin or slide. The exported note is not changed.
- PDFs: words printed inside a figure (axis numbers, legends, boxes of a flow chart) are gathered in one line under its caption, “(In the figure: …)”, instead of standing in the text as paragraphs, headings or formulas.
- PDFs: notes under a table are whole and stand below it. The letter of a note no longer becomes a paragraph of its own, and notes are no longer the last row of the table. Table headers with raised letters are read in one row, and author lists in BMJ papers no longer run into the text.
- PDFs: the letters of table notes in JMIR papers are superscripts and no longer part of the word or number (“LSMc” → “LSM<sup>c</sup>”, “0.840e” → “0.840<sup>e</sup>”). The number after an author’s name stays outside the link.
- PDFs: a page range broken over two lines (“29:667–” / “85. doi: …”) no longer starts a false reference [85]; the entry keeps its last page and its DOI.
- Preview page: DOIs, arXiv numbers, PubMed and PMC numbers and addresses without https can be opened, in the references, in the text and in the card a citation opens. The exported note is not changed.
- PDFs: tables whose cells are sentences over several lines, with no lines drawn between the rows, are read one row per row instead of one row per line of text.
- PDFs: the received, accepted and published dates stand in one line at the top of the note. Copyright, citation, editors and correspondence from the first page no longer interrupt the introduction; they are under “Article information” before the references.
- Preview page: more mentions open their reference: raised ones in square brackets such as [4,7–9], those right after a year or a two-letter name, and both ends of “[11]–[16]”.
- PDF text: a raised or lowered opening bracket stays with what it opens, so notes read `<sup>[1]</sup>` instead of `[<sup>1]</sup>`, and likewise in formulas.
- PDFs: pages that hold a full-width abstract or table above two columns are read column by column. The lines of the two columns no longer alternate.
- “Code availability” and “Data and code availability” keep their own heading and place. They used to be folded into “Data availability” without a word.
- “Quick PDF parse” failed on every PDF in browsers older than about Chrome 145, although the extension supports Chrome 121 and later.
- When you ask about several open articles, the ones that show only an abstract now have their full text looked for first. If a free copy exists but can’t be converted from here, one button opens it beside the AI site. The preview and AI tools that use `allow_abstract` do the same.
- “No open full text was found” is said only after a search. A free page in PubMed Central is no longer reported as “no full text”.
- Articles without an abstract, such as letters and comments: free versions are now looked up on publisher pages too, and a PubMed page is no longer called “only the abstract” or saved as an empty note.
- Asking an AI no longer says “Copied, but incomplete” when the full text merely came from another source, for example on a PubMed page. The preview page no longer shows that as a warning either.
- Formulas and tables that are only images are now named, with how many tables, because an AI cannot read them. Tables were not mentioned at all before.
- eLife: extra figures such as “Figure 2—figure supplement 1” are no longer left out, whether the text comes from the page or from Europe PMC, and long captions the page cuts short are saved in full. If one cannot be fetched, the result says so. The “Request a detailed protocol” link is no longer saved as text.
- Frontiers: citations link to their references again when the text comes from the page.
- Formulas that MathJax had not drawn yet (Springer, Nature) or had already drawn (eLife), and tables kept on their own pages (Springer, Nature), are no longer left out when the text comes from the page.
- Two formulas next to each other no longer run together, which made Obsidian read them as the start of a separate block.
- A human verification page is named as one, instead of “No article content was found”.

## [1.8.1] - 2026-12-30

### Fixed
- eLife: collapsed sections are no longer left out. eLife collapses Results, Discussion, Methods and others by itself in narrower windows, and when the text had to come from the page they were missing while the export still said “Saved”.

## [1.8.0] - 2026-12-30

### Changed
- Every screen is new: popup, page button and its messages, settings, preview, welcome page, notifications and toolbar badge. Your settings, keys and export records carry over, and exported Markdown is unchanged.
- The M↓ button saves with one click; it used to open a menu first. Right-click copies, hovering shows Copy and Hide, and it can be dragged. Hiding it offers an undo.
- The popup has one large button. It turns into the progress, and then into the result, in the same place.
- When a page only has an abstract, the most useful next step becomes the main button and the others are listed below it.
- The preview page saves with Ctrl/⌘+S.

## [1.7.2] - 2026-12-28

### Fixed
- While the browser’s save dialog is open, the page and the popup say so instead of “Converting…”. If the dialog is left open for four minutes, that is no longer shown or recorded as a failed export, and there is no Retry, which would have saved a second copy.
- “Saved” appears only once the file is really on disk. With “Ask where to save each file” on, it used to appear while the save dialog was still open, and also when you canceled or the disk was full. Each of these now has its own message.
- PLOS pages: the text under a figure title is exported again. Only the title was kept when the page itself was the source.
- Bold or italic text that ends in punctuation and runs straight into the next word (`**Methods:**We`) no longer shows its asterisks; a space is added so it renders.
- Settings keep what you typed when you close the tab straight away. A text field (API key, vault name, tags, file name…) used to be saved only after you clicked somewhere else, or after a short pause. Pasted values are saved at once.
- Pasting text that ends in a space into a settings field (`My `, then typing `Vault`) no longer drops the space.
- Removing a colour or size command from a formula no longer glues its neighbours together (`\beta\color{red}x` became `\betax`).
- A PDF parsing key pasted just before switching to the other provider is no longer lost.
- Terminal commands and code that PLOS prints one line per paragraph are exported as one code block.
- References from Springer Nature journals have a space between the journal name and the volume (`Science 181`, not `Science181`).
- Firefox: the extension can connect to the local MCP server. Firefox's default policy turned the `ws://127.0.0.1` address into `wss://`, so it never connected, and an idle background page was closed after 30 seconds.
- File names no longer keep invisible characters from a title (zero-width spaces, soft hyphens). Firefox refuses such names, so nothing was saved. Joined emoji and Persian joiners are only dropped for Firefox downloads.

## [1.7.1] - 2026-12-25

### Fixed
- Settings tabs respond as soon as the page appears. A click in the first moments used to be ignored.

## [1.7.0] - 2026-12-24

### Added
- **Look before you save**: "Preview & pick" in the popup opens the whole article on one page, with formulas, tables and images. Untick the sections you don't need, or select "Main text only" to leave out references and appendices; the token count updates as you go. Copy, download or save just that selection. Citations whose entry was left out become plain `[12]` instead of broken footnotes.

### Improved
- A Methods subsection called "Metrics" is no longer dropped when the article is read from the page.
- **No more long waits on Europe PMC**: When the page already shows the article's text and its tables, an export waits at most 3 seconds for Europe PMC and then uses the page. Before, a slow or failing Europe PMC could hold an export for up to 16 seconds. Pages that only link to their tables still wait for the full version.

### Security
- The formula renderer behind the preview (`katex`) moves to 0.19, clear of a low-severity advisory. Formulas look the same.

## [1.6.0] - 2026-12-23

### Added
- **Save straight into your notes folder**: Pick a folder once in Settings. The popup, page button, shortcut and right-click menu then write the `.md` file and its images there, and PDF parsing results go there too. If the browser withdraws access, one click in the popup restores it. A failed write says why and never turns into a download.
- **Save to Obsidian**: Where a browser can't write to a folder, enter your vault name to create the note in one click.
- **First-use guide**: A page opens after installation and walks you through opening a sample article, exporting it and choosing where notes go. Reopen it from Settings › About.
- **Copy diagnostics**: After a failed export, copy a short text for a bug report. It holds only the extension version, page type, error code, route and duration, never a title, link, article text or key.
- **Exports survive the popup**: They run in the background; reopen the popup to see progress and the result.

### Improved
- **One switch for images**: "Save images locally" replaces the separate ZIP buttons and "Include images". It is on by default for a notes folder; downloads become a ZIP whose note is named after the article; copying always keeps online links. If you had turned images off, they stay off.
- **Settings regrouped**: Saving, Format, Page & appearance, PDF & keys, Advanced and About, the same in all three extensions. MCP and other technical options are under Advanced, and the popup no longer shows MCP while it is off.
- **Restore defaults**: Resets options only. API keys, the notes folder, the Obsidian vault, the pairing key and recent exports are kept.
- Recent exports also list failed exports, saved PDFs and parsing results. Existing entries are kept.
- After a failure the main button becomes Retry. The "Obsidian" chip, which only changes the file's properties, is now "Obsidian properties".
- **Paywalled articles show the next step first**: When only the abstract is readable, the popup replaces the metadata and export buttons with the workable options, best one first: a free version, an Elsevier API key, quick PDF parse, the publisher's page, or exporting only the abstract. No scrolling needed. "Add an Elsevier API key" opens Settings on that field.
- **Pair MCP once**: The settings page no longer generates a key the service doesn't know. Paste the key from `npx to-md-mcp init` into one extension; the other two show a 6-digit code that you check and allow from the connected one (needs to-md-mcp 0.3+; pasting still works with older versions). A wrong key is now reported as "The service is running, but the pairing key doesn't match", with a way to fix it.

### Fixed
- A reference whose text already ends with its DOI no longer shows the DOI link twice.

### Internal
- Removed the bundled `mcp/`; `to-md-mcp` replaces it (see the README for how to move over) and now bundles this repository's JATS conversion, so offline reads and browser exports match. `tests/gateway-parity.test.js` checks it.
- **Unidirectional layering & shared SSoT governance**: Split JATS front/back-matter extraction (`jats-front-back.js`) and popup PDF controls (`pdf-panel.js`), unified shared infrastructure across `arxiv-md`, `zhihu-md`, and `journal-md`, and enforced zero circular dependencies, strict layer boundaries, and zero orphan modules via `eslint` rules and `tests/architecture-boundaries.test.js`.

## [1.5.4] - 2026-12-22

### Improved
- **Vault-first popup**: When the local Vault is available, "Save to Vault" becomes the primary popup action and "Export Markdown" steps down to secondary. The button node is actually moved, so keyboard Tab order and screen-reader order match what is on screen.

### Internal
- The MCP bridge connection layer (handshake, heartbeat, reconnect, Direct Vault Save) now lives in `src/utils/mcp-connection.js` and `mcp-protocol.js`, byte-identical with zhihu-md and arxiv-md; site-specific values live in `mcp-identity.js`. `npm run check:parity` in to-md-mcp guards the copies. Vault saves wait at most 60 seconds.

## [1.5.3] - 2026-12-17

### Improved & Cleaned Up
- **Popup & Settings visual polish**: Visually separated the one-shot "Copy BibTeX" action chip from stateful toggle pills ("Images", "Obsidian"); rendered filename template variables (`{title}`, `{year}`, etc.) as monospace `<code>` pills; added the "Changes save automatically" sidebar footer hint; removed redundant card drop-shadows and added a clean scroll-fade mask to the narrow-screen horizontal tab bar.
- **Accessibility & dark-mode contrast**: Shared `ui-v3.css` expands switch hit targets to `46×34px` (WCAG 2.2 AA `≥24×24px`) and switches the checked dark-mode teal switch knob to `--brand-on` (`#041d1c`) for crisp >7.8:1 contrast.
- **Legacy cleanup & refreshed store assets**: Removed unused `ui-v2.css` and `series.css`, and refreshed README and Chrome Web Store screenshots to the current v3 interface.

## [1.5.2] - 2026-12-15

### Fixed & Improved
- **Pasteable pairing token**: The Pairing Token field in Settings is no longer read-only, so the shared token printed by `npx to-md-mcp init` can be pasted in. Malformed input (must be 16–128 letters, digits, `-` or `_`) keeps the previous token and shows an inline error. Fixes pairing being impossible when following the `to-md-mcp` docs.
- **Settings now point to the unified MCP**: MCP help text, the error hint, and "Copy config" now use `npx -y to-md-mcp` with a shared `TO_MD_TOKEN` instead of cloning the repo to run `mcp/bin.js`.
- **Duplicated settings field**: "Vault subfolder" was rendered five extra times in the Export and PDF panels with the same element id, so edits in some copies were never saved. Only the one in the Agent / MCP panel remains, and a test now rejects duplicated ids.
- **Refreshed screenshots**: README popup and settings screenshots now show the current v1.5 interface.

## [1.5.1] - 2026-12-14

### Fixed & Improved
- **MCP Bridge Hardening**: Guarded `tabs.query` in `export_url` against match-pattern wildcards and errors, and reduced initial reconnect backoff from `2000ms` to `500ms` for faster recovery during `to-md-mcp` Broker failover.
- **Dependency Security**: Applied non-breaking `npm audit` updates (`ws` and transitive dependencies).

## [1.5.0] - 2026-12-12

### Added
- **Batch MCP & Academic ID Resolution**: Added `journal_batch_save`, automatic PMCID / PMID / DOI resolution in MCP tools, Vault subdirectory (`vaultSubdir`) saving, `append_bibtex` pass-through, and estimated LLM token stats.
- **Unified Router Support**: Drop-in compatible with [`to-md-mcp`](https://github.com/Tendo33/to-md-mcp) (`npx -y to-md-mcp`) for managing Journal, arXiv, and Zhihu extensions from a single MCP server entry.

### Improved & Fixed
- Added popup action icons, tablist accessibility improvements, and clamped per-image fetch timeouts to batch deadlines in MCP batch exports.
- Hardened `mcp/ws-bridge.js` HTTP timeouts and liveness reporting, and updated `PRIVACY.md` to v1.5.0 with loopback-only (`127.0.0.1:17391`) MCP bridge disclosure.

## [1.4.0] - 2026-12-07

### Added

- **v3 UI Redesign & Apple-Grade Unified Motion System**: Unified `ui-v3.css` design language with manual Light / Dark / System theme switcher, popup quick bar (Images, Obsidian, one-click Copy BibTeX) and Recent Exports list, two-column settings navigation, tactile press/spring-release physics, sliding segmented indicators, origin-anchored FAB menu reveal, interruptible toast transitions, and refined `prefers-reduced-motion` support.
- **Agent / MCP Local Bridge & Direct Vault Save**: Zero extra browser permissions via loopback `ws://127.0.0.1` + 32-hex pairing token for Claude Code / Cursor / Claude Desktop; starting `mcp/bin.js` with `--vault-dir` (`JOURNAL_MD_VAULT_DIR` / `TO_MD_VAULT_DIR`) unlocks one-click "Save to Vault" in the popup writing Markdown + uncompressed `images/` directly into the allowlisted Vault directory.
- **Output Customization & Zotero / BibTeX Workflow**: Custom filename templates with `{citekey}`, `{year}`, `{author}`, `{title}`, `{doi}` placeholders, Obsidian YAML Front Matter with custom tags, and optional appended `@article` BibTeX citations.

### Changed

- **40× Faster JATS XML Engine & O(N) WebSocket Framing**: Replaced $O(N^2)$ `getElementsByTagName('*')` scans in `dom-utils.js` with iterative zero-allocation traversal, removed redundant `cloneNode(true)` mutations in `jats.js`, and introduced a strict single-pass `FastXmlDOMParser` in `mcp/jats-converter.js` (with full `xmlns` resolution and automatic JSDOM fallback for internal DTD `<!ENTITY>` declarations), cutting 200 KB JATS conversion from ~233 ms to ~5.8 ms with byte-identical output. Upgraded `mcp/ws-frame.js` to an $O(N)$ zero-copy chunk queue + 32-bit word XOR (~89× faster on 8 MB payloads).
- Removed dead legacy `tokens.css` and deduplicated shared animation rules into `ui-v3.css`.

### Fixed

- Fixed narrow popup / options layout overflow on 320px–360px viewports, non-blocking recent export recording, and `prefers-reduced-motion` spinner overrides.

## [1.3.2] - 2026-12-04

### Fixed

- Preserve exported `.md` and `.zip` filenames in Chrome / Edge via a local offscreen Blob download page when other installed extensions listen to `downloads.onDeterminingFilename` (preventing fallback to `download.md` / `下载.md`).
- Fix status state colors and polish options/popup layout.

### Changed

- Reuse article extraction results and index ZIP assets for faster exports; update 14-site copy.

## [1.3.1] - 2026-11-29

### Fixed

- Popup footer stays one line in English. The shortcut half no longer shrinks; only the menu hint can be truncated, and the version stays whole. The English hint is now "Right-click menu".

## [1.3.0] - 2026-11-29

### Added
- "Show in folder" in the popup after a save: reveals the `.md` or `.zip` you just downloaded in your file manager, matching arXiv to Markdown and Zhihu to Markdown.

## [1.2.0] - 2026-11-13

### Added
- Elsevier full-text API: with your own Elsevier API key (Settings → Publisher full-text APIs, with a key test), an Elsevier article page that shows only the abstract — ScienceDirect, Cell, or any `10.1016/` article opened on PubMed or Europe PMC — gets its structured full text from api.elsevier.com, which grants it when your network is subscribed. New parser for Elsevier's XML (sections, highlights, MathML, CALS tables, figures with ScienceDirect images, structured references); `source_route: xml-elsevier`. Tried before free versions. ScienceDirect becomes a supported site (citation and abstract from the page, body from the API). New host permissions: `www.sciencedirect.com`, `api.elsevier.com`.
- "Quick PDF parse" in the popup: downloads the article PDF on the page (with your sign-in) and converts its text layer to Markdown with pdf.js — two-column reading order, running headers and page numbers removed, headings by size and numbering, hyphenation joined, captions and references. Seconds instead of minutes, no key, nothing sent to any service (`source_route: pdf-text`). `pdf-fast.js` (pdf.js, Apache-2.0) is injected only when used. Checked on a single-column PLOS article and a two-column conference paper.
- Oxford Academic figures are packed into ZIP exports: their images come from `oup.silverchair-cdn.com`, which does not allow web pages to download them, so the background fetches them (new host permission).
- Elsevier XML: text before an inline display formula or a list inside a paragraph is no longer dropped.
- New sites: Wiley Online Library (and society journals on `*.onlinelibrary.wiley.com`), Cell Press, Oxford Academic and Taylor & Francis Online. Like the other publishers they try Europe PMC first and otherwise export the page, so a subscription article you have access to exports in full. Adapters written against the live pages (2026-11-05); fixtures keep only the page structure with placeholder text.
- When a page only shows the abstract, look up a legal free version by DOI: Unpaywall (PMC copies, repositories, arXiv) and bioRxiv / medRxiv (preprint of the published article). PMC copies and bioRxiv / medRxiv preprints are exported as structured full text, with the journal page's citation and a note naming the version (`fulltext_source`, `fulltext_version` in the front matter, `source_route: jats-preprint` for preprints). Other free versions are listed in the popup; repository PDFs can be parsed with one click, arXiv preprints link to arXiv to Markdown. New setting "Look for a free version when only the abstract is shown" (on by default). New host permissions: `api.unpaywall.org`, `api.biorxiv.org`, `www.biorxiv.org`, `www.medrxiv.org`.

### Changed
- Refreshed UI, same visual language as arXiv to Markdown and Zhihu to Markdown: popup is a single white surface with a tinted current-article panel and a hairline task container; secondary buttons are borderless light fills, the primary button is flat, and switches, segmented controls and fields share 8–14px radii. Settings groups are hairline containers and radio cards show selection with a single tinted outline. In-page FAB menu and toast use the same neutral tokens and softer popover. Light and dark both re-checked for text and control contrast.
- Firefox packages are rejected by `verify:dist` when they still contain `background.service_worker`. Chrome packages already omit `browser_specific_settings`. Same split as arXiv to Markdown and Zhihu to Markdown.
- Packaging and release now match arXiv to Markdown and Zhihu to Markdown: `npm run package` builds both browsers, verifies each dist, and writes `build/journal-md-v<version>-chrome.zip`, `-firefox.zip`, and `SHA256SUMS.txt`. CI and the tag-only Release workflow use the same steps.
- A page that only shows the abstract (usually an article you don't have access to) no longer produces a file silently. The popup says why and links to the full text and to PDF parsing; "Export abstract anyway" still exports the abstract (marked `abstract_only`). The in-page button and shortcut show the same message.
- PDF parsing with PaddleOCR downloads the article PDF in your browser first and uploads the file, so subscription PDFs you have access to (campus network, institutional sign-in) can be parsed; the service could not download them from the link. If the download fails, the link is sent as before. MinerU is unchanged (link only).

## [1.1.1] - 2026-11-04

### Changed
- Store short description (`extDescription`) no longer lists site names; the first Chrome Web Store submission was rejected for keyword spam. The detailed store description drops the site list and third-party product names as well; the full list of supported sites stays in the README.

## [1.1.0] - 2026-11-03

### Changed
- "Token" is now "Key" / "API key" everywhere, the same word arXiv to Markdown uses.
- Options: the language picker sits in a "General" card as a row like arXiv to Markdown's; the six planned sites are one line under the site list instead of six rows; the PDF section is titled "PDF parsing".
- Popup: the full-text row reads "Open-access version first · This page ✓" instead of the internal route names.
- Visual: solid primary button, lighter off-state switches, segmented controls with a raised selected item, 13px help text.
- Chinese extension name unified with the series: 「Journal to Markdown」 in every language (was 「期刊全文转 Markdown」), like arXiv to Markdown and Zhihu to Markdown.
- Options page uses the shared "to Markdown" series shell (same as the other two): icon, product name, "Settings" and a version chip in the header; footer with GitHub, issue, privacy and changelog links and the other extensions in the series. New `series.css`, byte-identical across the three repositories.
- Popup: unsupported pages show the series empty state (icon, title, where to go) and keep the buttons in place, disabled; the footer shows the export shortcut as a key and the version, like the other two. The export button has the download icon.
- Store short description rewritten; new `docs/store-listing.md`.
- README restructured to the series layout (install, usage, settings, permissions, privacy, series), with a settings screenshot.

## [1.0.0] - 2026-11-01

First public release.

### Added
- Export to Markdown from PubMed Central, Europe PMC, PubMed, Springer Link / BMC / SpringerOpen, Nature / Scientific Reports, Frontiers, MDPI, PLOS and eLife article pages.
- Structured full text first: Europe PMC JATS (by PMCID, or looked up by DOI on publisher pages, open access only) and Frontiers' own XML; the page itself as fallback. `source_route` in the front matter records which one was used.
- Markdown output with YAML front matter, TeX math, GFM or HTML tables, figure captions, footnoted references with DOI links, back-matter sections and supplementary file links; PubMed and Europe PMC pages without full text are exported as abstract only and marked so.
- In-page M↓ floating button with a menu (Download .md, Download ZIP, Copy, Hide), keyboard and screen-reader support and dark mode; a setting to hide it.
- Download ZIP: `article.md` plus `images/`, links rewritten to the local files; Springer / BMC / Nature and PLOS images are fetched through their image servers (granted at install); images that cannot be downloaded keep their web links and a notice names the host.
- Optional PDF parsing with PaddleOCR (default) or MinerU using your own token, built on the pdf-parse-core shared with arXiv to Markdown. The popup offers it once the selected service has a token and sends the PDF link directly, with no confirmation.
- All permissions are granted at install (Chrome / Edge and Firefox alike); the extension declares no optional permissions and never asks for one while in use. Firefox data collection: `websiteContent`, `authenticationInfo`.
- Toolbar popup, right-click menu, `Alt+Shift+J` shortcut, options page, English and Chinese interface (extension name 「期刊全文转 Markdown」 in Chinese).
- Chrome / Edge and Firefox (140+) builds; release workflow on tag push.
- Icon: an open journal with an M↓ mark on teal (#0f766e), with a hand-tuned 16px toolbar version.

### Fixed (since the M1 preview)
- Nature JATS: "is available for this paper at 10.1038/…" sentences now keep their subject and link the DOI; a supplementary file listed twice appears once (QA JM-09).
- Europe PMC pages without full text no longer include site chrome (author information, full-text links, share panel, affiliation numbers, a second abstract) and are marked `abstract_only` (QA JM-10).
- Review nits N-A..N-E: identity check tests, no PMCID back-fill from the request, parentheses in image links, stale single-page DOM detection, permission notes; background messages are accepted only from extension pages and supported-site content scripts.
- Options title stays on one line at 320px; the "Structured full text: checked on export" hint is shown in the muted colour.
- ZIP: images on publisher pages come from the publisher's own image URLs (PMC as fallback); the message names the site that refused images (QA JM-M2-01).
- MDPI: reliable export after the page re-renders (formulas read from the page's server HTML), figure images kept; every failed export shows a message (QA JM-M2-02, M2-03).
- PLOS JATS: figures no longer point at formula images from their captions (QA JM-M2-04); placeholder "undefined" author names dropped (M2-06); JM-09 also fixed on the PMC page route.
- Licence detection: read only from the article's licence box, `<head>` `rel="license"` or licence metadata (not reference-list links); any restrictive entry (NC / ND / SA) makes the article not open access (review M-1, N7, N1, N2). It no longer gates PDF parsing.
- ZIP: Springer / BMC / Nature (media.springernature.com) and PLOS (its image storage) images are packed; the earlier optional-permission prompt was removed in favour of install-time access.
- The floating button and its in-page messages follow the language chosen in Settings, and switch in place when it changes.
- Options: the "Get a token" link is at least 24×24 px (WCAG 2.5.8).
- Brand colour is teal #0f766e (matching the icon) in light and dark mode; the floating button stays clear of cookie banners (QA JM-M2-07).

[1.0.0]: https://github.com/Tendo33/journal-md/releases/tag/v1.0.0
