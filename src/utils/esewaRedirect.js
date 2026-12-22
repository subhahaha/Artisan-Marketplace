// eSewa's payment page expects a normal form POST, so build a hidden form
// from the signed fields the server gave us and submit it. This leaves our
// site and loads eSewa's page.
export function submitToEsewa(url, fields) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = url;

  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}