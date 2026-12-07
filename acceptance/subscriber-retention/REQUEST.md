# Request

The request, word for word:

---
"The privacy page (/privacy, #150) says: 'Your email address stays until you unsubscribe. After that it is deleted within 30 days. An address that was never confirmed is deleted after 48 hours.' Make the pipeline do this: on every run, delete from the private database each subscriber that unsubscribed 30 or more days ago and each address still unconfirmed 48 hours or more after it was added. Confirmed subscribers are never deleted by it. The periods come from settings with defaults 48 hours and 30 days (invariant 9). It works in local mode and on Cloudflare, and does nothing where there is no private database. Its record of a run gives counts only, never an address."
---
