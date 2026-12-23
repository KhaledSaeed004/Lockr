export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-8">
      <h1 className="text-3xl font-bold">Hello World</h1>
      <p className="mt-2 text-gray-500">
        Check <a href="/api/health" className="underline">/api/health</a>
      </p>
    </main>
  );
}
