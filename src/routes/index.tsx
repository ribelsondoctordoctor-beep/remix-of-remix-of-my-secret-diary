import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "My Secret Diary" },
      { name: "description", content: "O teu diário secreto, partilhado só com quem tem a KEY." },
      { property: "og:title", content: "My Secret Diary" },
      { property: "og:description", content: "O teu diário secreto, partilhado só com quem tem a KEY." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

// Temporary: runs the original single-file app unchanged until the restructure.
function Index() {
  return (
    <iframe
      src="/legacy/index.html"
      title="My Secret Diary"
      className="fixed inset-0 h-full w-full border-0"
      allow="microphone"
    />
  );
}
