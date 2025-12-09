import { NextRequest, NextResponse } from 'next/server';

// Helper function to check if a product exists by title
async function checkProductByTitle(
  storeDomain: string,
  apiToken: string,
  title: string
): Promise<{ exists: boolean; productId?: number }> {
  if (!title) return { exists: false };

  try {
    // Search products by title using GraphQL
    const graphqlUrl = `https://${storeDomain}/admin/api/2024-10/graphql.json`;
    const query = `
      query {
        products(first: 10, query: "title:'${title.replace(/'/g, "\\'")}'") {
          edges {
            node {
              id
              title
            }
          }
        }
      }
    `;

    const response = await fetch(graphqlUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': apiToken,
      },
      body: JSON.stringify({ query }),
    });

    if (!response.ok) {
      return { exists: false };
    }

    const data = await response.json();
    if (data.data?.products?.edges?.length > 0) {
      // Check for exact title match (case-insensitive)
      const exactMatch = data.data.products.edges.find((edge: any) => 
        edge.node.title.toLowerCase() === title.toLowerCase()
      );
      
      if (exactMatch) {
        const productId = exactMatch.node.id;
        const numericId = productId ? parseInt(productId.split('/').pop() || '0') : undefined;
        return { exists: true, productId: numericId };
      }
    }

    return { exists: false };
  } catch (error) {
    console.error('Error checking product by title:', error);
    return { exists: false };
  }
}

// Helper function to check if a product exists by ID (source ID stored in metafield)
async function checkProductById(
  storeDomain: string,
  apiToken: string,
  sourceId: string | number
): Promise<{ exists: boolean; productId?: number }> {
  if (!sourceId) return { exists: false };

  try {
    const graphqlUrl = `https://${storeDomain}/admin/api/2024-10/graphql.json`;
    const query = `
      query {
        products(first: 250, query: "metafield:custom.source_id:'${sourceId}'") {
          edges {
            node {
              id
              title
            }
          }
        }
      }
    `;

    const response = await fetch(graphqlUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': apiToken,
      },
      body: JSON.stringify({ query }),
    });

    if (!response.ok) {
      return { exists: false };
    }

    const data = await response.json();
    if (data.data?.products?.edges?.length > 0) {
      const productId = data.data.products.edges[0].node.id;
      const numericId = productId ? parseInt(productId.split('/').pop() || '0') : undefined;
      return { exists: true, productId: numericId };
    }

    return { exists: false };
  } catch (error) {
    console.error('Error checking product by ID:', error);
    return { exists: false };
  }
}

export async function POST(request: NextRequest) {
  console.log("Upload products route - with duplicate checking");
  try {
    const { products, shopifyStoreDomain, shopifyAdminApiToken } = await request.json();
    
    if (!shopifyStoreDomain || !shopifyAdminApiToken) {
      return NextResponse.json(
        { error: 'Shopify Store Domain and Admin API Token are required.' },
        { status: 400 }
      );
    }
    
    if (!products || !Array.isArray(products) || products.length === 0) {
      return NextResponse.json(
        { error: 'Products array is required and must not be empty.' },
        { status: 400 }
      );
    }

    // Remove protocol if present and ensure proper format
    const storeDomain = shopifyStoreDomain.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const apiUrl = `https://${storeDomain}/admin/api/2024-10/products.json`;

    const results = [];
    const errors = [];
    const skipped = [];

    // Upload products one by one with duplicate checking
    for (const product of products) {
      try {
        const productTitle = product.title || 'Untitled Product';
        const productId = product.id?.toString() || '';

        // Check for duplicates by title OR by ID
        let duplicateFound = false;
        let duplicateReason = '';
        let existingProductId: number | undefined;

        // First check by title
        const titleCheck = await checkProductByTitle(storeDomain, shopifyAdminApiToken, productTitle);
        if (titleCheck.exists) {
          duplicateFound = true;
          duplicateReason = `Duplicate found by title: "${productTitle}"`;
          existingProductId = titleCheck.productId;
        }

        // If not found by title, check by ID
        if (!duplicateFound && productId) {
          const idCheck = await checkProductById(storeDomain, shopifyAdminApiToken, productId);
          if (idCheck.exists) {
            duplicateFound = true;
            duplicateReason = `Duplicate found by ID: ${productId}`;
            existingProductId = idCheck.productId;
          }
        }

        if (duplicateFound) {
          skipped.push({
            product: productTitle,
            reason: duplicateReason,
            existingProductId: existingProductId,
          });
          continue;
        }

        // Transform product data to Shopify format
        const shopifyProduct = {
          product: {
            title: productTitle,
            body_html: product.body_html || product.description || '',
            vendor: product.vendor || '',
            product_type: product.product_type || product.type || '',
            tags: product.tags ? (Array.isArray(product.tags) ? product.tags.join(', ') : product.tags) : '',
            variants: product.variants && product.variants.length > 0
              ? product.variants.map((variant: any) => ({
                  price: variant.price || '0.00',
                  sku: variant.sku || '',
                  inventory_quantity: variant.inventory_quantity || 0,
                  weight: variant.weight || 0,
                  weight_unit: variant.weight_unit || 'kg',
                  requires_shipping: variant.requires_shipping !== undefined ? variant.requires_shipping : true,
                  taxable: variant.taxable !== undefined ? variant.taxable : true,
                }))
              : [{
                  price: '0.00',
                  sku: '',
                  inventory_quantity: 0,
                }],
            images: product.images && product.images.length > 0
              ? product.images.map((img: any) => ({
                  src: img.src || img,
                  alt: img.alt || productTitle,
                }))
              : [],
            // Store product ID in metafield for future duplicate checking
            metafields: productId ? [
              {
                namespace: 'custom',
                key: 'source_id',
                value: productId,
                type: 'single_line_text_field',
              }
            ] : [],
          }
        };

        const response = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Shopify-Access-Token': shopifyAdminApiToken,
          },
          body: JSON.stringify(shopifyProduct),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.errors || `HTTP error! status: ${response.status}`);
        }

        const data = await response.json();
        results.push({
          product: productTitle,
          success: true,
          shopifyProductId: data.product?.id,
        });
      } catch (error: any) {
        errors.push({
          product: product.title || 'Untitled Product',
          error: error.message || 'Unknown error',
        });
      }
    }

    return NextResponse.json({
      success: true,
      uploaded: results.length,
      skippedCount: skipped.length,
      failed: errors.length,
      results,
      skipped,
      errors,
    });
  } catch (error: any) {
    console.error('Upload error:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to upload products' },
      { status: 500 }
    );
  }
}

