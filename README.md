# Quiz Cache

Quiz Cache is an AI-powered flashcard generation application that helps you create study materials from your text and PDF documents. The application uses OpenAI's GPT models to automatically generate relevant question-answer pairs from your content.

## Live Demo

Visit [https://quizcache.noahatkins.com](https://quizcache.noahatkins.com) to try out Quiz Cache.

## Features

- Organize flashcards into projects, one per subject
- Generate cards from text files (.txt) or PDFs with your own OpenAI API key, or write them yourself
- Save projects to a folder on your computer, or in the browser
- Export and import backups
- Study with the keyboard: space to flip, arrows to move

## Where data is saved

In Chrome and Edge on a computer you can pick a folder. Each project is a readable JSON file in it:

```
your-folder/
  quizcache.json              settings
  projects/
    biology-101-1a2b3c4d.json one file per project
```

Other browsers keep projects in browser storage. Brave needs `brave://flags/#file-system-access-api` enabled first.

Your OpenAI API key stays in browser storage. It is never written to the folder or to exports. It passes through the app's server to OpenAI when you generate cards and isn't stored there.

## Getting Started

Requires Node.js 22.3 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Use `npm run typecheck` and `npm run build` to check changes.

## Technical Stack

- [Next.js](https://nextjs.org), React and Tailwind CSS
- [AI SDK](https://ai-sdk.dev) with OpenAI
- Public Sans and Roboto Mono typefaces

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

## Deployment

The application is deployed on Vercel. For your own deployment, you can use the [Vercel Platform](https://vercel.com/new) from the creators of Next.js.

Check out the [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
