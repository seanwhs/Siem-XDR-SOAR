/**
 * bundledRules.ts — the detection catalog that ships with TriadLab.
 * Sigma-flavored YAML, compiled at runtime by rules.ts (Module 5).
 */

export const BUNDLED_RULES_YAML: Array<{ id: string; yaml: string; stage: "shadow" | "canary" | "production" }> = [
  {
    id: "auth-unusual-geo",
    yaml: `
title: Authentication from Unusual Geography
id: 4a1f2b3c-0001-4a01-9a01-triadlab001
status: stable
description: Successful authentication for an account from a geography it has never used before
tags:
    - attack.t1078
logsource:
    category: authentication
    product: idp-x
    class_uid: 3002
detection:
    selection:
        src_endpoint.ip|contains: '203.0.113'
        status_id: 1
    condition: selection
falsepositives:
    - User traveling with corporate VPN disabled
level: high
stage: production
response: Validate travel, check concurrent sessions, prepare Class-B session revocation.
`,
    stage: "production",
  },
  {
    id: "auth-mfa-change",
    yaml: `
title: MFA Method Re-registration
id: 4a1f2b3c-0002-4a02-9a02-triadlab002
status: stable
description: MFA factor changed immediately after authentication - classic account-takeover step
tags:
    - attack.t1098
logsource:
    category: authentication
    product: idp-x
    class_uid: 3002
detection:
    selection:
        attributes.MFAMethodChanged|contains: 'true'
    condition: selection
falsepositives:
    - Legitimate device replacement
level: high
stage: production
response: Contact user via known channel; review group changes; gate session revocation on entity tier.
`,
    stage: "production",
  },
  {
    id: "cloud-new-access-key",
    yaml: `
title: Cloud Access Key Creation by Service Identity
id: 4a1f2b3c-0003-4a03-9a03-triadlab003
status: stable
description: New programmatic key created for a service identity - credential material creation
tags:
    - attack.t1098
    - attack.t1552
logsource:
    category: cloud
    product: cloud-iam
    class_uid: 3005
detection:
    selection:
        attributes.action|contains: 'CreateAccessKey'
    condition: selection
falsepositives:
    - Documented rotation runs
level: critical
stage: production
response: Verify rotation ticket; if none, Class-C disable of key with rollback documented.
`,
    stage: "production",
  },
  {
    id: "ps-encoded-command",
    yaml: `
title: PowerShell Encoded Command
id: 4a1f2b3c-0004-4a04-9a04-triadlab004
status: stable
description: PowerShell invoked with -enc obfuscation
tags:
    - attack.t1059.001
    - attack.t1027
logsource:
    category: process_creation
    product: edr-y
    class_uid: 1007
detection:
    selection:
        command.line|contains: '-enc'
        command.line|re: 'powershell'
    condition: selection
falsepositives:
    - Documented deployment scripts
level: high
stage: production
response: Collect process tree; check script origin; isolate endpoint only with approval for Tier-1 hosts.
`,
    stage: "production",
  },
  {
    id: "ransomware-shadow-copy",
    yaml: `
title: Volume Shadow Copy Deletion
id: 4a1f2b3c-0005-4a05-9a05-triadlab005
status: stable
description: vssadmin deleting shadow copies - classic pre-encryption behavior
tags:
    - attack.t1490
logsource:
    category: process_creation
    product: edr-y
    class_uid: 1007
detection:
    selection:
        command.line|startswith: 'cmd.exe /c vssadmin'
        command.line|contains: 'delete shadows'
    condition: selection
falsepositives:
    - Storage maintenance scripts
level: critical
stage: production
response: Immediate isolation candidate (Class-C); check file modification rates; open campaign correlation.
`,
    stage: "production",
  },
  {
    id: "ransomware-encrypt",
    yaml: `
title: Mass Encryption Tool Execution
id: 4a1f2b3c-0006-4a06-9a06-triadlab006
status: stable
description: Known ransomware staging executable pattern
tags:
    - attack.t1486
logsource:
    category: process_creation
    product: edr-y
    class_uid: 1007
detection:
    selection:
        command.line|contains: 'encrypt.exe --path'
    condition: selection
falsepositives:
    - None observed
level: critical
stage: production
response: Isolate, preserve evidence, hunt for same hash fleet-wide, notify incident command.
`,
    stage: "production",
  },
  {
    id: "net-rare-domain",
    yaml: `
title: Connection to Rare External Domain
id: 4a1f2b3c-0007-4a07-9a07-triadlab007
status: test
description: Egress to domains on the rare-domain watchlist (exfil-style naming)
tags:
    - attack.t1041
logsource:
    category: network
    product: netflow
    class_uid: 4001
detection:
    selection:
        attributes.domain|contains: 'example.net'
    condition: selection
falsepositives:
    - New legitimate SaaS vendors
level: medium
stage: canary
response: Enrich domain age and reputation; correlate with process tree on source host.
`,
    stage: "canary",
  },
  {
    id: "cloud-secret-read",
    yaml: `
title: Secret Store Read by Deployment Identity
id: 4a1f2b3c-0008-4a08-9a08-triadlab008
status: test
description: GetSecretValue outside documented rotation windows
tags:
    - attack.t1555
logsource:
    category: cloud
    product: cloud-iam
    class_uid: 3005
detection:
    selection:
        attributes.action|contains: 'GetSecretValue'
    condition: selection
falsepositives:
    - Documented rotation runs
level: high
stage: shadow
response: Cross-check rotation calendar; watch subsequent cloud actions from same identity.
`,
    stage: "shadow",
  },
];

export const BUNDLED_RULES = BUNDLED_RULES_YAML.map((r) => ({ ...r }));
