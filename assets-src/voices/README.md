# Voices

`lines.json` holds every line people on the street say. The game reads it, and so does whoever records it.

- `voices` lists each voice with a casting note.
- `text` is the subtitle, `spoken` adds delivery tags such as `[laughs]`, and `en` is the English subtitle.
- `priority` 1 is recorded first. `curse` marks mild swearing that a setting can turn off.
- `story.json` holds the words of the missions in the same format. Pieces with the same `talk` id make up one line, in `turn` order. Their `en` texts joined by spaces are the exact words in the mission script, which is how the game finds them. Each story character has a casting note under `voices`, and passers-by, Veer, and Meera use their voices from `lines.json`.
- Lines with a `talk` id in `lines.json` are overheard conversations. `turn` gives their order.

Never change the words of an id that exists. Add a new line with a new id instead.

Save one recording per line as `<id>.mp3` in `claude-scratchpad/voices/raw`, then run `python3 tools/bake_voices.py`. Lines without a recording show as subtitles only.

A second and third actor for the same words are `<id>@b.mp3` and `<id>@c.mp3`. `casting.json` names them as `housewife@b`. The game uses an actor once nine in ten of the voice's lines are recorded. For `child`, `@b` is a boy and `@c` a girl.

Mewari words and grammar follow the [Mewari Dictionary](https://www.eternalmewar.in/documents/mewari_dictionary.pdf) by NIRMAAN Society and the [phrase list](https://udaipurblog.com/common-translations-for-a-visitor-to-udaipur-hindi-english-mewari/) by UdaipurBlog. The lines themselves are original.
