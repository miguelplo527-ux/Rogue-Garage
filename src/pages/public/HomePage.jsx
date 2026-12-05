import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import StoreLayout from '../../components/layout/StoreLayout';
import ProductCard from '../../components/products/ProductCard';
import { ROUTES } from '../../config/routes';
import { ENV } from '../../config/env';
import { useProducts } from '../../hooks/useProducts';
import { CATEGORIES, CATEGORY_ICONS } from '../../utils/constants';
import { useFrequentModels } from '../../hooks/useFrequentModels';
import MovingCollection from '../../components/home/MovingCollection';
import TidalLens from '../../components/home/TidalLens';
import { useCollectionItems } from '../../hooks/useCollectionItems';

export default function HomePage() {
  const navigate = useNavigate();
  const { products, loading } = useProducts({});
  const [query, setQuery] = useState('');
  const frequentModels = useFrequentModels(5);
  const collection = useCollectionItems();

  const featured = useMemo(() => {
    const available = products.filter((p) => p.stock > 0);
    return (available.length >= 4 ? available : products).slice(0, 4);
  }, [products]);

  const goSearch = (e) => {
    e.preventDefault();
    const q = query.trim();
    navigate(q ? `${ROUTES.CATALOG}?q=${encodeURIComponent(q)}` : ROUTES.CATALOG);
  };

  const wa = `https://wa.me/${ENV.WHATSAPP_NUMBER}?text=${encodeURIComponent('Hola Rogue Garage, quiero asesoría para mi camioneta.')}`;

  return (
    <StoreLayout>
      {/* ✅ SECCIÓN HERO CON LA LUPA AL LADO DERECHO */}
      <section className="hero">
        <div className="container hero-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '3rem', alignItems: 'center' }}>
          
          {/* Lado Izquierdo: Textos y Botones */}
          <div>
            <h1>Haz que tu carro o camioneta refleje su propio carácter.</h1>
            <p className="lead">
              Personalización de alto nivel en Bogotá: body kits, volantes, iluminación y 
              accesorios premium para carros y camionetas. Piezas seleccionadas con asesoría directa.
            </p>
            <form className="hero-search" onSubmit={goSearch} role="search">
              <input
                type="search"
                placeholder="Busca por modelo, marca o pieza"
                aria-label="Buscar en el catálogo"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button type="submit">Buscar</button>
            </form>
            <div className="hero-models">
              <span>Modelos frecuentes:</span>
              {frequentModels.map((m) => (
                <Link key={m} className="chip" to={`${ROUTES.CATALOG}?q=${encodeURIComponent(m)}`}>{m}</Link>
              ))}
            </div>
            <div className="hero-actions">
              <Link to={ROUTES.CATALOG} className="btn btn-primary">Ver catálogo</Link>
              <a href={wa} target="_blank" rel="noreferrer" className="btn btn-ghost">
                <i className="fa-brands fa-whatsapp" /> Hablar con un asesor
              </a>
            </div>
          </div>

          {/* Lado Derecho: La Lupa (Más amplia para mejor calidad visual) */}
          <div style={{ width: '100%', maxWidth: '750px', margin: '0 auto' }}>
            <TidalLens />
          </div>

        </div>
      </section>

      {/* ✅ SECCIÓN DE LA COLECCIÓN (Ahora ocupa todo el ancho de la pantalla) */}
      <section className="section" style={{ paddingTop: '3rem', paddingBottom: '3rem' }}>
        <div className="container" style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
          <div style={{ width: '100%' }}>
            <MovingCollection items={collection} />
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <h2>Compra por categoría</h2>
              <p>Elevamos la presencia de tu carro o camioneta al siguiente nivel, con diseño y acabados de lujo.</p>
            </div>
          </div>
          <div className="cat-grid">
            {CATEGORIES.map((c) => (
              <Link key={c} to={`${ROUTES.CATALOG}?cat=${encodeURIComponent(c)}`} className="cat-tile">
                <i className={`fa-solid ${CATEGORY_ICONS[c] || 'fa-star'}`} aria-hidden="true" />
                {c}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="section-head">
            <div>
              <h2>Destacados</h2>
              <p>Lo más reciente de nuestro catálogo.</p>
            </div>
            <Link to={ROUTES.CATALOG} className="link-more">Ver todo el catálogo</Link>
          </div>
          {loading ? (
            <p className="loader">Cargando productos...</p>
          ) : featured.length === 0 ? (
            <div className="empty">
              <i className="fa-solid fa-box-open" />
              <h3>Estamos preparando el catálogo</h3>
              <p>Pronto verás aquí nuestros productos.</p>
            </div>
          ) : (
            <div className="product-grid">
              {featured.map((p) => <ProductCard key={p.id} product={p} />)}
            </div>
          )}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="values-grid">
            <div className="value">
              <i className="fa-solid fa-car-side" />
              <h3>Acabados y piezas a la altura de tu vehículo.</h3>
              <p>De carros a camionetas de gama alta: todo lo necesario para dejar su nave al pelo, con lujo y presencia de sobra.</p>
            </div>
            <div className="value">
              <i className="fa-solid fa-comments" />
              <h3>Asesoría directa</h3>
              <p>Te ayudamos a elegir la pieza correcta para tu modelo antes de comprar.</p>
            </div>
            <div className="value">
              <i className="fa-solid fa-location-dot" />
              <h3>Desde Bogotá</h3>
              <p>Conocemos el mercado local y te atendemos de forma cercana, sin intermediarios.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="cta-band">
            <div>
              <h2>¿No encuentras tu referencia?</h2>
              <p>Cuéntanos qué camioneta tienes y buscamos la pieza por ti.</p>
            </div>
            <a href={wa} target="_blank" rel="noreferrer" className="btn btn-wa">
              <i className="fa-brands fa-whatsapp" /> Escribir por WhatsApp
            </a>
          </div>
        </div>
      </section>
    </StoreLayout>
  );
}