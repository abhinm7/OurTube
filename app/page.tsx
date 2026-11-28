export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-16">
      <section className="flex w-full max-w-4xl flex-col items-center text-center">
        <div className="mb-8 flex h-20 w-20 items-center justify-center rounded-[28px] bg-red-600 shadow-lg shadow-red-600/20">
          <div className="ml-1 h-0 w-0 border-y-[12px] border-l-[18px] border-y-transparent border-l-white" />
        </div>
        <h1 className="text-5xl font-bold tracking-tight sm:text-7xl">
          OurTube
        </h1>
        <p className="mt-5 max-w-xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">
          Your place to watch, share, and discover videos with the world.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <a
            href="#discover"
            className="inline-flex h-12 items-center justify-center rounded-full bg-red-600 px-6 font-semibold text-white transition-colors hover:bg-red-700"
          >
            Start watching
          </a>
          <a
            href="#upload"
            className="inline-flex h-12 items-center justify-center rounded-full border border-zinc-300 px-6 font-semibold transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-900"
          >
            Upload a video
          </a>
        </div>
      </section>
    </main>
  );
}
