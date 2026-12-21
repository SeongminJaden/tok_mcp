const title = "Tok Agent · What will your Next.js deployment cost?";
const description = "Compare a static site and a server with a database on AWS in Seoul. Check your own Git changes with the free local CLI.";
const image = "https://raw.githubusercontent.com/SeongminJaden/tok_mcp/main/demo/next-static/media/poster-en.png";
export const metadata = {
  title, description,
  openGraph: { title, description, images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};
export default function Layout({ children }) {
  return <html lang="en"><body style={{margin:0}}>{children}</body></html>;
}
