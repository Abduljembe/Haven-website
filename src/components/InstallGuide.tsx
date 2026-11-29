export function InstallGuide() {
  const steps = [
    {
      num: '01.',
      title: 'Download the Haven APK',
      body: 'Choose the latest recommended release above and tap Download APK to save the signed Android package to your phone.',
    },
    {
      num: '02.',
      title: 'Allow installs from your browser',
      body: 'If Android prompts for permission, open Settings from the prompt and toggle on Allow from this source for your browser or file manager.',
    },
    {
      num: '03.',
      title: 'Install or update in place',
      body: 'Open the downloaded .apk file and tap Install or Update. Your chats, friends, and rooms stay intact when upgrading over an older build.',
    },
  ];

  return (
    <section id="install" className="mx-auto max-w-6xl px-6 py-20 border-b border-white/10">
      <div className="max-w-2xl">
        <p className="text-sm text-rose-200 font-medium">Android Installation</p>
        <h2 className="mt-2 text-2xl md:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
          How to install or update Haven
        </h2>
        <p className="mt-3 text-base text-slate-400 leading-relaxed">
          Every update installs directly on Android in under a minute without losing your account or
          active rooms.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-8">
        {steps.map((step) => (
          <div key={step.num} className="pt-6 border-t border-white/15">
            <span className="font-mono text-sm text-sky-400 tabular-nums">{step.num}</span>
            <h3 className="mt-2 text-lg font-semibold text-white">{step.title}</h3>
            <p className="mt-2 text-sm text-slate-400 leading-relaxed">{step.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
