import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import StoreLayout from '../../components/layout/StoreLayout';
import PaymentQrCard from '../../components/common/PaymentQrCard';
import { useCart } from '../../hooks/useCart';
import { useAuth } from '../../hooks/useAuth';
import { paymentsService } from '../../services/paymentsService';
import { PAYMENT_METHODS } from '../../config/paymentMethods';
import { formatMoney } from '../../utils/formatters';
import { ROUTES } from '../../config/routes';

const POLL_MS = 3000;
const MAX_TRIES = 20;

export default function OrderPage() {
  const [params] = useSearchParams();
  const reference = params.get('ref');
  const { clearCart } = useCart();
  const { isAdmin } = useAuth();
  const [order, setOrder] = useState(null);
  const [state, setState] = useState('loading');
  const [confirming, setConfirming] = useState(false);
  const tries = useRef(0);
  const cleared = useRef(false);

  const loadOrder = async () => {
    const o = await paymentsService.getOrderByReference(reference);
    if (!o) {
      setState('missing');
      return null;
    }
    setOrder(o);
    setState('found');
    if (o.status === 'pagado' && !cleared.current) {
      cleared.current = true;
      clearCart();
    }
    return o;
  };

  useEffect(() => {
    if (!reference) {
      setState('missing');
      return undefined;
    }
    let timer;
    let cancelled = false;

    const check = async () => {
      try {
        const o = await loadOrder();
        if (cancelled || !o) return;
        tries.current += 1;
        if (o.status === 'pendiente' && tries.current < MAX_TRIES) {
          timer = setTimeout(check, POLL_MS);
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) setState('error');
      }
    };

    check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference]);

  const handleVerifyPaid = async () => {
    if (!reference) return;
    setConfirming(true);
    try {
      await paymentsService.markOrderAsPaid(reference);
      await loadOrder();
      toast.success('Pago verificado: stock actualizado y salida registrada');
    } catch (err) {
      console.error(err);
      toast.error('No se pudo verificar el pago: ' + (err.message || 'Revisa la consola'));
    } finally {
      setConfirming(false);
    }
  };

  const status = order?.status;
  const methodInfo =
    PAYMENT_METHODS.find((m) => m.label === order?.payment_method) || PAYMENT_METHODS[0];

  return (
    <StoreLayout floating={false}>
      <div className="container">
        <div className="page-title">
          <h1>Tu pedido</h1>
          {reference && <p>Referencia: {reference}</p>}
        </div>

        <div className="section" style={{ paddingTop: 16 }}>
          {state === 'loading' && <p className="loader">Consultando tu pedido...</p>}

          {state === 'error' && (
            <div className="empty">
              <i className="fa-solid fa-triangle-exclamation" />
              <h3>No pudimos consultar tu pedido</h3>
              <p>Recarga la página en unos segundos. Si ya pagaste, tu pedido quedará registrado.</p>
            </div>
          )}

          {state === 'missing' && (
            <div className="empty">
              <i className="fa-solid fa-box-open" />
              <h3>No encontramos este pedido</h3>
              <p>Revisa que hayas iniciado sesión con la misma cuenta con la que hiciste el pedido.</p>
              <Link to={ROUTES.CATALOG} className="btn btn-primary">Ver catálogo</Link>
            </div>
          )}

          {state === 'found' && order && (
            <section className="panel" aria-live="polite">
              {status === 'pagado' && (
                <>
                  <h2>
                    <i className="fa-solid fa-circle-check" style={{ color: 'var(--success)' }} aria-hidden="true" />{' '}
                    ¡Pago verificado y recibido!
                  </h2>
                  <p>
                    Gracias por tu compra. Te contactaremos al {order.customer_phone} para coordinar el envío a{' '}
                    {order.shipping_address}, {order.shipping_city}.
                  </p>
                </>
              )}

              {status === 'pendiente' && (
                <>
                  <h2>
                    <i className="fa-solid fa-hourglass-half" style={{ color: 'var(--accent)' }} aria-hidden="true" />{' '}
                    Pendiente de pago por {order.payment_method || 'Nequi / Daviplata'}
                  </h2>
                  <p>
                    Realiza el envío por el valor exacto que figura en el QR e indica tu referencia{' '}
                    <strong>{order.reference}</strong>.
                  </p>

                  <PaymentQrCard
                    reference={order.reference}
                    paymentMethod={order.payment_method || methodInfo.label}
                    accountLabel={methodInfo.accountLabel}
                    accountValue={methodInfo.accountValue}
                    holderName={methodInfo.holderName}
                    amount={order.total}
                  />

                  {isAdmin && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleVerifyPaid}
                      disabled={confirming}
                    >
                      {confirming ? 'Verificando pago...' : 'Verificar y marcar como pagado'}
                    </button>
                  )}
                </>
              )}

              {(status === 'rechazado' || status === 'anulado') && (
                <>
                  <h2>
                    <i className="fa-solid fa-circle-xmark" style={{ color: 'var(--danger)' }} aria-hidden="true" />{' '}
                    El pedido no se completó
                  </h2>
                  <p>No se realizó ningún cobro. Puedes volver al carrito para intentarlo de nuevo.</p>
                  <Link to={ROUTES.CART} className="btn btn-primary">Volver al carrito</Link>
                </>
              )}

              <dl className="data-list">
                {(order.order_items || []).map((i) => (
                  <div key={i.id}>
                    <dt>{i.quantity} x {i.name}</dt>
                    <dd>{formatMoney(i.quantity * i.unit_price)}</dd>
                  </div>
                ))}
                <div>
                  <dt>Total exacto</dt>
                  <dd>{formatMoney(order.total)}</dd>
                </div>
              </dl>

              {status === 'pagado' && (
                <Link to={ROUTES.CATALOG} className="btn btn-ghost">Seguir comprando</Link>
              )}
            </section>
          )}
        </div>
      </div>
    </StoreLayout>
  );
}