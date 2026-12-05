# Security policy

Codexus Technologies takes the security of Codexus POS and of our customers' data seriously.

## Reporting a vulnerability

Please do not open a public issue for security problems. Instead, contact Codexus Technologies privately through the organisation's GitHub profile with a description of the issue and steps to reproduce it. We aim to respond within two business days.

## Recommendations for every installation

* Change all demo passwords and PINs before going live
* Set a long, random `JWT_SECRET`
* Serve Codexus POS over HTTPS when it is reachable outside your local network
* Give each person their own account with the lowest role they need
* Download backups regularly and store them somewhere safe
* Keep Node.js and Codexus POS up to date
