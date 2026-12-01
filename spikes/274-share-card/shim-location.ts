// workerd has WorkerGlobalScope but no self.location; HarfBuzz's loader reads its href.
(globalThis as { location?: unknown }).location ??= { href: "http://localhost/" };
