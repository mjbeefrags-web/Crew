import { useState } from "react";
import { Link } from "react-router-dom";
import type { AdminMessage } from "../../../domain/admin";
import { useCan, useCustomers, useMessages } from "../data";
import { ago, dayTime, plural } from "../format";
import { Block, Empty, PageHead, Pager } from "../kit";

/** Opens the crew's own mail app: the API can't send a reply. */
export const replyLink = (message: AdminMessage) =>
  `mailto:${encodeURIComponent(message.email).replace("%40", "@")}?subject=${encodeURIComponent(
    `Re: ${message.topic || "Your message to CREW"}`,
  )}`;

export default function Inbox() {
  const can = useCan();
  const [page, setPage] = useState(1);
  const messages = useMessages(page);
  const customers = useCustomers();
  return (
    <>
      <PageHead
        title="Inbox"
        note={
          messages.data
            ? `${plural(messages.data.total, "message")} from the contact page, newest first. Replies open in your mail app.`
            : undefined
        }
      />
      <Block query={messages} rows={6}>
        {(list) =>
          list.items.length ? (
            <>
              <ul className="oc-letters" aria-busy={messages.isFetching}>
                {list.items.map((message) => {
                  const account = customers.data?.items.find(
                    (item) =>
                      item.email.toLowerCase() === message.email.toLowerCase(),
                  );
                  return (
                    <li key={message.id}>
                      <article>
                        <header>
                          <h2>{message.topic || "No topic"}</h2>
                          <p>
                            {message.name || "No name"}, {message.email}
                          </p>
                          <time
                            dateTime={message.createdAt}
                            title={dayTime(message.createdAt)}
                          >
                            {ago(message.createdAt)}
                          </time>
                        </header>
                        <p className="oc-letter-text">{message.message}</p>
                        <footer>
                          <a
                            className="oc-btn oc-btn--go"
                            href={replyLink(message)}
                          >
                            Reply by email
                          </a>
                          {can("orders.view") && (
                            <Link
                              className="oc-btn"
                              to={`/admin/orders?q=${encodeURIComponent(message.email)}`}
                            >
                              Their orders
                            </Link>
                          )}
                          {account && (
                            <Link
                              className="oc-btn"
                              to={`/admin/customers?customer=${encodeURIComponent(account.id)}`}
                            >
                              Their account
                            </Link>
                          )}
                        </footer>
                      </article>
                    </li>
                  );
                })}
              </ul>
              <Pager
                page={list.page}
                pageSize={list.pageSize}
                total={list.total}
                busy={messages.isFetching}
                noun="message"
                onPage={setPage}
              />
            </>
          ) : (
            <Empty title="No messages yet">
              Anything sent from the shop’s contact page lands here.
            </Empty>
          )
        }
      </Block>
    </>
  );
}
