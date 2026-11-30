"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/ui-icon";

const questions = [
  { question: "How will I know my order is confirmed?", answer: "We’ll use the contact details you share at checkout for order updates and delivery details. Online payments are confirmed after the payment provider verifies them." },
  { question: "When will my order arrive?", answer: "Our team will confirm the delivery estimate with you. You can also use your order reference and mobile number on the Track Order page." },
  { question: "How do I pay?", answer: "Choose cash on delivery or an enabled Razorpay or UPI option at checkout. Online options appear when the shop has configured its payment provider." },
  { question: "Can I change or cancel an order?", answer: "Reach out as soon as you can with your order reference. We’ll do our best to help before it has shipped." },
];

export default function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [prepared, setPrepared] = useState(false);

  function prepareEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const subject = encodeURIComponent(`A note from ${form.name}`);
    const body = encodeURIComponent(`${form.message}\n\nReply to: ${form.email}`);
    window.location.href = `mailto:hello@mahakalpan.in?subject=${subject}&body=${body}`;
    setPrepared(true);
  }

  return <div className="contact-page content-width">
    <div className="page-heading"><span className="eyebrow">A real person, just a note away</span><h1>Help &amp; contact.</h1><p>Questions, a little feedback, or just want to say hello? We’re right here.</p></div>
    <div className="contact-layout">
      <form className="checkout-card contact-form" onSubmit={prepareEmail}><h2>Send us a little note.</h2><p>We’ll make sure it finds its way to the right person.</p><label>Your name<input required minLength={2} maxLength={100} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder="What should we call you?" /></label><label>Email address<input required type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} placeholder="Where we can write back" /></label><label>How can we help?<textarea required minLength={5} maxLength={2000} value={form.message} onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))} placeholder="Tell us what’s on your mind…" /></label><button className="button button--wine checkout-submit">Write to our team <Icon name="arrowUpRight" size={17} /></button>{prepared && <p className="form-success" role="status">Your email app should open with your message ready to send. If it didn’t, write to <a href="mailto:hello@mahakalpan.in">hello@mahakalpan.in</a>.</p>}</form>
      <aside className="contact-side"><div className="contact-card"><span className="contact-icon"><Icon name="mail" size={24} /></span><span className="eyebrow">A note from us</span><h2>We’re happy to help.</h2><p>For anything about an order, include your order reference so we can find it quickly.</p><a className="contact-email" href="mailto:hello@mahakalpan.in">hello@mahakalpan.in <Icon name="arrowUpRight" size={14} /></a></div><div className="contact-card"><span className="eyebrow">A few quick answers</span><h2>Good to know.</h2>{questions.map((item) => <details className="contact-faq" key={item.question}><summary>{item.question}</summary><p>{item.answer}</p></details>)}<Link href="/track-order" className="text-link">Track an existing order <Icon name="arrowUpRight" size={14} /></Link></div></aside>
    </div>
  </div>;
}
