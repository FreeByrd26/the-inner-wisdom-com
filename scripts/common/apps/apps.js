window.Apps = {
  async executeApp(executorName, options) {
    //console.log("executor options: " + JSON.stringify(options));
    if (options.message) {
      //todo call what?
    }

    //automatically handle simple redirects, anything more complex is delegated to the executor

    if (options.redirect && !options.data && !options.content) {
      this.redirect(options);
    } else {                                                    //
      const executor = await import(`${resources}/scripts/common/apps/${executorName}.js?v=${resourcesVersion}`);
      if (executor) {
        executor.default(options);
      }
    }
  },

  redirect(options) {
    if (options.redirect.method === "POST") {
      this.postForm(options.redirect);
    } else {/*if (options.redirect.method === "GET") {*/
      this.getUrl(options.redirect);
    }
  },

  getUrl(options) {
    if (options.parameters) {
      options.url += "?" + new URLSearchParams(options.parameters).toString();
    }

    window.location.href = options.url;
  },

  postForm(options) {
    const form = document.createElement("form");
    form.method = "POST";
    form.action = options.url;
    form.style.display = "none";

    for (const [name, value] of Object.entries(options.parameters)) {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = value;
      form.appendChild(input);
    }

    document.body.appendChild(form);
    form.submit();
  }
}
