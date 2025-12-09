'use client'
import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';

// Define the shape of the context data
interface AppContextType {
    storeUrl: string;
    setStoreUrl: (newValue: string) => void;
    viewMode: 'card' | 'list';
    setViewMode: (mode: 'card' | 'list') => void;
    toggleViewMode: () => void;
    selectedProducts: any[];
    toggleProductSelection: (product: any) => void;
    isProductSelected: (productId: string | number) => boolean;
    clearSelectedProducts: () => void;
    selectedCollections: any[];
    toggleCollectionSelection: (collection: any) => void;
    isCollectionSelected: (collectionId: string | number) => boolean;
    clearSelectedCollections: () => void;
}

// Create the context with a default value
const AppContext = createContext<AppContextType | undefined>(undefined);

// Context Provider Component
export const AppProvider = ({ children }: { children: ReactNode }) => {
    const [storeUrl, setStoreUrl] = useState<string>('');
    const [viewMode, setViewMode] = useState<'card' | 'list'>('card');
    const [selectedProducts, setSelectedProducts] = useState<any[]>([]);
    const [selectedCollections, setSelectedCollections] = useState<any[]>([]);

    useEffect(() => {
        if(localStorage.getItem('storeUrl')){
            const url = localStorage.getItem('storeUrl') || "";
            setStoreUrl(url);
        }
        // Load view mode from localStorage
        const savedViewMode = localStorage.getItem('viewMode') as 'card' | 'list' | null;
        if (savedViewMode) {
            setViewMode(savedViewMode);
        }
        // Load selected products from localStorage
        const savedSelectedProducts = localStorage.getItem('selectedProducts');
        if (savedSelectedProducts) {
            try {
                setSelectedProducts(JSON.parse(savedSelectedProducts));
            } catch (e) {
                console.error('Error parsing selected products:', e);
            }
        }
        // Load selected collections from localStorage
        const savedSelectedCollections = localStorage.getItem('selectedCollections');
        if (savedSelectedCollections) {
            try {
                setSelectedCollections(JSON.parse(savedSelectedCollections));
            } catch (e) {
                console.error('Error parsing selected collections:', e);
            }
        }
    }, []);

    // Save selected products to localStorage whenever it changes
    useEffect(() => {
        localStorage.setItem('selectedProducts', JSON.stringify(selectedProducts));
    }, [selectedProducts]);

    // Save selected collections to localStorage whenever it changes
    useEffect(() => {
        localStorage.setItem('selectedCollections', JSON.stringify(selectedCollections));
    }, [selectedCollections]);

    const toggleViewMode = () => {
        const newMode = viewMode === 'card' ? 'list' : 'card';
        setViewMode(newMode);
        localStorage.setItem('viewMode', newMode);
    };

    const handleSetViewMode = (mode: 'card' | 'list') => {
        setViewMode(mode);
        localStorage.setItem('viewMode', mode);
    };

    const getProductId = (product: any): string => {
        return product.id?.toString() || product.handle || `${product.title}-${product.variants?.[0]?.id || ''}`;
    };

    const isProductSelected = (productId: string | number): boolean => {
        return selectedProducts.some(product => {
            const id = getProductId(product);
            return id === productId.toString();
        });
    };

    const toggleProductSelection = (product: any) => {
        const productId = getProductId(product);
        
        setSelectedProducts(prev => {
            const isSelected = prev.some(selected => {
                const selectedId = getProductId(selected);
                return selectedId === productId;
            });

            if (isSelected) {
                return prev.filter(selected => {
                    const selectedId = getProductId(selected);
                    return selectedId !== productId;
                });
            } else {
                return [...prev, product];
            }
        });
    };

    const clearSelectedProducts = () => {
        setSelectedProducts([]);
    };

    const getCollectionId = (collection: any): string => {
        return collection.id?.toString() || collection.handle || `${collection.title || ''}`;
    };

    const isCollectionSelected = (collectionId: string | number): boolean => {
        return selectedCollections.some(collection => {
            const id = getCollectionId(collection);
            return id === collectionId.toString();
        });
    };

    const toggleCollectionSelection = (collection: any) => {
        const collectionId = getCollectionId(collection);
        
        setSelectedCollections(prev => {
            const isSelected = prev.some(selected => {
                const selectedId = getCollectionId(selected);
                return selectedId === collectionId;
            });

            if (isSelected) {
                return prev.filter(selected => {
                    const selectedId = getCollectionId(selected);
                    return selectedId !== collectionId;
                });
            } else {
                return [...prev, collection];
            }
        });
    };

    const clearSelectedCollections = () => {
        setSelectedCollections([]);
    };

    return (
        <AppContext.Provider value={{ 
            storeUrl, 
            setStoreUrl, 
            viewMode, 
            setViewMode: handleSetViewMode,
            toggleViewMode,
            selectedProducts,
            toggleProductSelection,
            isProductSelected,
            clearSelectedProducts,
            selectedCollections,
            toggleCollectionSelection,
            isCollectionSelected,
            clearSelectedCollections
        }}>
            {children}
        </AppContext.Provider>
    );
};

// Custom hook to use the context
export const useAppContext = () => {
    const context = useContext(AppContext);
    if (!context) {
        throw new Error('useAppContext must be used within an AppProvider');
    }
    return context;
};