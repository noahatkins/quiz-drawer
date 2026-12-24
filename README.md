<img src="app/icon.svg" alt="" width="72" height="72">

# Quiz Drawer

An open source, private study tool connected to your AI agent.

Ask Claude, Codex or Antigravity for flashcards on whatever you're working on, then study them in the web app or have your agent quiz you. Your cards are files in a folder on your computer. There is no account and no API key.

## Live Demo

Visit [https://quizdrawer.noahatkins.com](https://quizdrawer.noahatkins.com) to try out Quiz Drawer.

## Features

- Have your agent make cards from documents, notes, code or a conversation, or write them yourself
- Get quizzed by your agent, or study in the web app
- Organize flashcards into projects, one per subject
- Save projects to a folder on your computer that the app and your agent share and keep in sync
- Export and import backups
- Study with the keyboard: space to flip, arrows to move, 1 and 2 to mark a card missed or right
- Practice the cards you keep missing

## Connect your agent

The plugin lets your agent make cards from whatever you're working on and quiz you on them. It uses the AI you already have. It needs [Node.js](https://nodejs.org) 20 or newer.

In Claude Code:

```
/plugin install quiz-drawer --marketplace noahatkins/quiz-drawer
```

In Codex, run `codex plugin marketplace add noahatkins/quiz-drawer`, then install Quiz Drawer from `/plugins`.

Then ask for flashcards, or say "quiz me". The first time, it asks which folder to use. Pick the same folder in the web app to see the cards there too. The choice is saved in `~/.quizdrawer/config.json` and shared by every AI tool on the computer.

The plugin is in the [agent-plugins.org](https://agent-plugins.org) format with extra files for Claude. It loads in Claude Code. Codex and Antigravity haven't been tried yet.

## Where data is saved

In Chrome and Edge on a computer you can pick a folder. Each project is a readable JSON file in it:

```
your-folder/
  quizdrawer.json             settings
  projects/
    biology-101-1a2b3c4d.json one file per project
```

The app and AI tools can change the same project at once. Each save starts from the file as it is on disk and combines the changes. Fields the app doesn't know are left as they are.

Other browsers keep projects in browser storage. Brave needs `brave://flags/#file-system-access-api` enabled first.

## Privacy

The web app never uploads your cards. They stay in your folder or your browser. When you use the plugin, your agent reads the cards it needs, so those go to whichever AI provider you use, under its terms.

## Getting Started

Requires Node.js 22.3 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Use `npm run typecheck`, `npm test` and `npm run build` to check changes.

The plugin is in `plugin/`. Its server is bundled into `plugin/server.mjs`, which is committed so that installing it needs no build. Run `npm run build:plugin` after changing `plugin/src` or the shared code in `app/lib`. Keep the version in `plugin/plugin.json` and `plugin/.claude-plugin/plugin.json` the same.

## Technical Stack

- [Next.js](https://nextjs.org), React and Tailwind CSS
- [Model Context Protocol](https://modelcontextprotocol.io) server for the plugin
- Public Sans and Roboto Mono typefaces

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

## Deployment

The application is deployed on Vercel. For your own deployment, you can use the [Vercel Platform](https://vercel.com/new) from the creators of Next.js.

Check out the [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
