# Server Integrations

Adapters for external systems. Business modules call these interfaces, never provider SDKs directly.

- `storage/` - object storage for verification documents and profile images.
- `notifications/` - SMS, email, and in-app adapters.
- `payments/` - future only; no payment code exists in the MVP.

Each adapter owns its provider details and maps them to a small internal interface.
