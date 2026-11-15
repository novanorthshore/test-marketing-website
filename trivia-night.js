const triviaRsvpForm = document.querySelector("[data-trivia-rsvp-form]");

if (triviaRsvpForm) {
  const submitButton = triviaRsvpForm.querySelector("[data-trivia-rsvp-submit]");
  const statusElement = triviaRsvpForm.querySelector("[data-trivia-rsvp-status]");

  const setLoading = (loading) => {
    submitButton.disabled = loading;
    submitButton.textContent = loading ? "Submitting..." : "Submit RSVP";
  };

  const setStatus = (message, type = "") => {
    statusElement.textContent = message;
    statusElement.className = `rsvp-status${type ? ` is-${type}` : ""}`;
  };

  triviaRsvpForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!triviaRsvpForm.reportValidity()) {
      return;
    }

    const formData = new FormData(triviaRsvpForm);
    setStatus("");
    setLoading(true);

    try {
      const response = await fetch("/.netlify/functions/submit-trivia-rsvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"),
          email: formData.get("email"),
          groupSize: formData.get("groupSize"),
          instagram: formData.get("instagram"),
        }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok || !result?.ok) {
        throw new Error(result?.error || "Your RSVP could not be saved. Please try again.");
      }

      window.location.assign("/trivia-thank-you.html");
    } catch (error) {
      setStatus(error.message, "error");
      setLoading(false);
    }
  });
}
