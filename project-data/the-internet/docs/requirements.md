# The Internet: Login Requirements

## INT-001: Display the login form

Status: Active
Priority: High

### Description

The site provides a login page where a user can enter a username and password.

### Expected result

The page at `/login` shows the heading `Login Page`, a field labelled `Username`, a field labelled `Password`, and a button labelled `Login`.


## INT-002: Log in

Status: Active
Priority: Critical
Role: standard

### Description

A user can reach the secure area by submitting the account's valid credentials.

### Expected result

After signing in with the account's username and password on `/login`, the application navigates to `/secure` and shows the heading `Secure Area` and the message `You logged into a secure area!`.

### Negative cases

- Wrong password: signing in with the account's username and the password `wrong-password` is prevented, the page remains at `/login`, and the message `Your password is invalid!` is shown.
- Unknown username: signing in with the username `unknown-user` and the password `wrong-password` is prevented, the page remains at `/login`, and the message `Your username is invalid!` is shown.


## INT-003: Log out

Status: Active
Priority: High
Role: standard

### Description

A signed-in user can leave the secure area.

### Expected result

After signing in, when the user clicks `Logout` on `/secure`, the application navigates to `/login` and shows the message `You logged out of the secure area!`.
