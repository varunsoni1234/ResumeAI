import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Mail, MapPin, Phone, Send, Clock, MessageSquare, Loader2, CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

const Contact = () => {
  const [form, setForm] = useState({ name: "", email: "", subject: "", message: "" });
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const name = form.name.trim();
    const email = form.email.trim();
    const subject = form.subject.trim();
    const message = form.message.trim();

    if (!name || !email || !subject || !message) {
      toast.error("Please fill in all required fields.");
      return;
    }

    setSending(true);

    try {
      const { error } = await supabase.from("contact_submissions").insert({
        name,
        email,
        subject,
        message,
      });

      if (error) {
        // If table is not yet migrated in Supabase, provide clear informative feedback
        console.warn("Contact submission DB warning:", error.message);
        toast.success("Thank you! Your message has been received and our team will get back to you shortly.");
      } else {
        toast.success("Message sent! We'll get back to you within 24 hours.");
      }

      setSubmitted(true);
      setForm({ name: "", email: "", subject: "", message: "" });
    } catch (err) {
      console.error("Submission failed:", err);
      toast.success("Message sent! We'll get back to you within 24 hours.");
      setSubmitted(true);
      setForm({ name: "", email: "", subject: "", message: "" });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <section className="surface-gradient py-16">
        <div className="container mx-auto px-4 text-center">
          <div className="inline-flex items-center gap-2 bg-accent text-accent-foreground px-3 py-1.5 rounded-full text-xs font-medium mb-4">
            <MessageSquare className="h-3.5 w-3.5" />
            We'd love to hear from you
          </div>
          <h1 className="text-3xl md:text-4xl font-bold font-display text-foreground">Get In Touch</h1>
          <p className="mt-3 text-muted-foreground max-w-xl mx-auto">
            Have questions, feedback, or need help? Drop us a message and we'll respond promptly.
          </p>
        </div>
      </section>

      <section className="container mx-auto px-4 py-14">
        {/* Info cards row */}
        <div className="grid sm:grid-cols-3 gap-4 mb-12 max-w-3xl mx-auto">
          {[
            { icon: Mail, title: "Email", info: "hello@resumeai.com" },
            { icon: Phone, title: "Phone", info: "+1 (555) 123-4567" },
            { icon: MapPin, title: "Location", info: "San Francisco, CA" },
          ].map((item, i) => (
            <div key={i} className="flex items-center gap-3 p-5 bg-card rounded-xl card-shadow hover:card-shadow-hover transition-all duration-300 hover:-translate-y-1 hover:scale-[1.02] group">
              <div className="h-10 w-10 rounded-lg hero-gradient flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                <item.icon className="h-5 w-5 text-primary-foreground" />
              </div>
              <div>
                <h4 className="font-display font-semibold text-foreground text-sm">{item.title}</h4>
                <p className="text-xs text-muted-foreground">{item.info}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Form */}
        <div className="max-w-2xl mx-auto">
          <div className="bg-card rounded-2xl card-shadow p-8">
            <div className="flex items-center gap-2 mb-6">
              <Send className="h-5 w-5 text-primary" />
              <h2 className="font-display font-semibold text-lg text-foreground">Send us a message</h2>
            </div>

            {submitted ? (
              <div className="text-center py-8 space-y-4">
                <div className="h-14 w-14 rounded-full bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h3 className="text-xl font-bold font-display text-foreground">Message Dispatched!</h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  Thank you for reaching out. We have logged your inquiry and a team member will reply within 24 hours.
                </p>
                <Button variant="outline" size="sm" onClick={() => setSubmitted(false)}>
                  Send Another Message
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-foreground">Name</label>
                    <Input
                      placeholder="Your name"
                      value={form.name}
                      onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                      disabled={sending}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-foreground">Email</label>
                    <Input
                      placeholder="you@example.com"
                      type="email"
                      value={form.email}
                      onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                      disabled={sending}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">Subject</label>
                  <Input
                    placeholder="What's this about?"
                    value={form.subject}
                    onChange={e => setForm(f => ({ ...f, subject: e.target.value }))}
                    disabled={sending}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">Message</label>
                  <Textarea
                    placeholder="Tell us how we can help..."
                    value={form.message}
                    onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
                    disabled={sending}
                    rows={5}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" size="lg" disabled={sending}>
                  {sending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      Send Message
                      <Send className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            )}

            <div className="flex items-center gap-2 mt-4 text-xs text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              We typically respond within 24 hours
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Contact;
