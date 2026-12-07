import { useState, useEffect, useMemo } from 'react';
import { Search, Save, Wrench, AlertCircle, Package as PackageIcon, FileText, Download, Printer, Mail, CheckSquare, Square, List, LayoutGrid, Tag, ImageIcon, Wand2, ClipboardList, RotateCcw, Layers, TrendingUp } from 'lucide-react';
import { Product } from '../types';
import { inventoryService } from '../services/inventoryService';
import { backupService } from '../services/backupService';
import { GiroNfeReport } from '../components/GiroNfeReport';

interface MaintenanceProps {
}

interface StockAdjustment {
    ce: number;
    sc: number;
    sp: number;
}

interface ProductEdit {
    product: Product;
    name: string;
    image_url: string;
    adjustments: StockAdjustment;
    observations: string;
}

interface InventoryItem {
    product: Product;
    original: { ce: number; sc: number; sp: number };
    current: { ce: number; sc: number; sp: number };
    diff: { ce: number; sc: number; sp: number };
}

export const Maintenance: React.FC<MaintenanceProps> = () => {
    const [products, setProducts] = useState<Product[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [success, setSuccess] = useState('');
    const [error, setError] = useState('');
    const [editedProducts, setEditedProducts] = useState<Map<string, ProductEdit>>(new Map());

    // Reporting & Tabs State
    const [activeTab, setActiveTab] = useState<'stock' | 'report' | 'brand' | 'inventory' | 'giro'>('stock');
    const [selectedProducts, setSelectedProducts] = useState<Set<string>>(new Set());
    const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
    const [inventorySearch, setInventorySearch] = useState('');
    const [productCache, setProductCache] = useState<Map<string, Product>>(new Map());
    const [selectedBrand, setSelectedBrand] = useState('');
    const [selectedBrandLogo, setSelectedBrandLogo] = useState('');
    const [updatingBrand, setUpdatingBrand] = useState(false);
    const [allBrands, setAllBrands] = useState<string[]>([]);
    const [selectedReportBrands, setSelectedReportBrands] = useState<string[]>([]);
    const [selectingByBrand, setSelectingByBrand] = useState(false);
    const [stockFilter, setStockFilter] = useState<'all' | 'zero' | 'non-zero'>('all');

    const displayedProducts = useMemo(() => {
        if (activeTab === 'inventory') return [];
        return products.filter(product => {
            if (activeTab === 'report') {
                const totalStock = (product.stock_ce || 0) + (product.stock_sc || 0) + (product.stock_sp || 0);
                if (stockFilter === 'zero' && totalStock !== 0) return false;
                if (stockFilter === 'non-zero' && totalStock === 0) return false;
            }
            return true;
        });
    }, [products, activeTab, stockFilter]);

    const visibleSelectedCount = useMemo(() => {
        return Array.from(selectedProducts).filter(id => {
            const p = productCache.get(id);
            if (!p) return false;
            const totalStock = (p.stock_ce || 0) + (p.stock_sc || 0) + (p.stock_sp || 0);
            if (stockFilter === 'zero' && totalStock !== 0) return false;
            if (stockFilter === 'non-zero' && totalStock === 0) return false;
            return true;
        }).length;
    }, [selectedProducts, productCache, stockFilter]);

    useEffect(() => {
        loadProducts();
        loadBrands();
    }, []);

    const loadBrands = async () => {
        try {
            const brands = await inventoryService.getBrands();
            setAllBrands(brands);
        } catch (err) {
            console.error('Error loading brands:', err);
        }
    };

    // Update cache whenever products change
    useEffect(() => {
        if (products.length > 0) {
            setProductCache(prev => {
                const newCache = new Map(prev);
                products.forEach(p => newCache.set(p.id, p));
                return newCache;
            });
        }
    }, [products]);

    const loadProducts = async () => {
        setLoading(true);
        try {
            const data = await inventoryService.getAllProducts(100);
            setProducts(data);
        } catch (err) {
            setError('Erro ao carregar produtos');
        } finally {
            setLoading(false);
        }
    };

    const handleSearch = async () => {
        if (!searchQuery.trim()) {
            loadProducts();
            return;
        }

        setLoading(true);
        try {
            const results = await inventoryService.searchProducts(searchQuery);
            setProducts(results);
        } catch (err) {
            setError('Erro ao buscar produtos');
        } finally {
            setLoading(false);
        }
    };

    const getProductEdit = (product: Product): ProductEdit => {
        return editedProducts.get(product.id) || {
            product,
            name: product.name,
            image_url: product.image_url || '',
            adjustments: { ce: 0, sc: 0, sp: 0 },
            observations: product.observations || ''
        };
    };

    const handleAdjustmentChange = (productId: string, branch: 'ce' | 'sc' | 'sp', value: string) => {
        const product = products.find(p => p.id === productId);
        if (!product) return;

        const currentEdit = getProductEdit(product);
        const adjustment = value === '' ? 0 : parseInt(value) || 0;

        const updatedEdit: ProductEdit = {
            ...currentEdit,
            adjustments: {
                ...currentEdit.adjustments,
                [branch]: adjustment
            }
        };

        setEditedProducts(prev => new Map(prev).set(productId, updatedEdit));
    };

    const handleNameChange = (productId: string, value: string) => {
        const product = products.find(p => p.id === productId);
        if (!product) return;

        const currentEdit = getProductEdit(product);
        const updatedEdit: ProductEdit = {
            ...currentEdit,
            name: value
        };

        setEditedProducts(prev => new Map(prev).set(productId, updatedEdit));
    };

    const handleImageChange = (productId: string, value: string) => {
        const product = products.find(p => p.id === productId);
        if (!product) return;

        const currentEdit = getProductEdit(product);
        const updatedEdit: ProductEdit = {
            ...currentEdit,
            image_url: value
        };

        setEditedProducts(prev => new Map(prev).set(productId, updatedEdit));
    };

    const handleMagicSearch = (productId: string) => {
        const product = products.find(p => p.id === productId);
        if (!product) return;

        // Intelligent approach: Use product name to construct a search query
        const searchTerms = product.name;

        // For now, let's open Google Images in a new tab as the most "intelligent/reliable" search tool
        const googleImagesUrl = `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(searchTerms)}`;
        window.open(googleImagesUrl, '_blank');

        setSuccess(`Pesquisa aberta para "${searchTerms}". Copie o endereço da imagem e cole no campo abaixo.`);
        setTimeout(() => setSuccess(''), 5000);
    };

    const handleObservationsChange = (productId: string, value: string) => {
        const product = products.find(p => p.id === productId);
        if (!product) return;

        const currentEdit = getProductEdit(product);
        const updatedEdit: ProductEdit = {
            ...currentEdit,
            observations: value.slice(0, 500) // Limit to 500 characters
        };

        setEditedProducts(prev => new Map(prev).set(productId, updatedEdit));
    };

    const calculateNewStock = (current: number, adjustment: number): number => {
        const newValue = current + adjustment;
        return Math.max(0, newValue); // Don't allow negative stock
    };

    const handleSave = async () => {
        if (editedProducts.size === 0) {
            setError('Nenhuma alteração para salvar');
            return;
        }

        setSaving(true);
        setError('');
        setSuccess('');

        try {
            const edits = Array.from(editedProducts.values());

            for (const edit of edits) {
                // Apply name adjustment
                if (edit.name !== edit.product.name) {
                    await inventoryService.updateProductName(edit.product.id, edit.name);
                }

                // Apply image adjustment
                if (edit.image_url !== (edit.product.image_url || '')) {
                    await inventoryService.updateProductImage(edit.product.id, edit.image_url);
                }

                // Apply stock adjustments
                if (edit.adjustments.ce !== 0 || edit.adjustments.sc !== 0 || edit.adjustments.sp !== 0) {
                    await inventoryService.adjustStock(edit.product.id, edit.adjustments);
                }

                // Update observations
                if (edit.observations !== (edit.product.observations || '')) {
                    await inventoryService.updateObservations(edit.product.id, edit.observations);
                }
            }

            setSuccess(`${editedProducts.size} produto(s) atualizado(s) com sucesso!`);
            setEditedProducts(new Map());

            // Reload to show updated data
            await loadProducts();
        } catch (err: any) {
            setError(err.message || 'Erro ao salvar alterações');
        } finally {
            setSaving(false);
        }
    };

    const isEdited = (productId: string): boolean => {
        const edit = editedProducts.get(productId);
        if (!edit) return false;

        return edit.name !== edit.product.name ||
            edit.image_url !== (edit.product.image_url || '') ||
            edit.adjustments.ce !== 0 ||
            edit.adjustments.sc !== 0 ||
            edit.adjustments.sp !== 0 ||
            edit.observations !== (edit.product.observations || '');
    };

    const handleQuickSave = async (productId: string) => {
        const edit = editedProducts.get(productId);
        if (!edit) return;

        setSaving(true);
        setError('');
        setSuccess('');

        try {
            let changesCount = 0;

            // Apply name adjustment
            if (edit.name !== edit.product.name) {
                await inventoryService.updateProductName(edit.product.id, edit.name);
                changesCount++;
            }

            // Apply image adjustment
            if (edit.image_url !== (edit.product.image_url || '')) {
                await inventoryService.updateProductImage(edit.product.id, edit.image_url);
                changesCount++;
            }

            // Apply stock adjustments
            if (edit.adjustments.ce !== 0 || edit.adjustments.sc !== 0 || edit.adjustments.sp !== 0) {
                await inventoryService.adjustStock(edit.product.id, edit.adjustments);
                changesCount++;
            }

            // Update observations
            if (edit.observations !== (edit.product.observations || '')) {
                await inventoryService.updateObservations(edit.product.id, edit.observations);
                changesCount++;
            }

            if (changesCount > 0) {
                setSuccess(`Produto ${productId} atualizado com sucesso!`);
                setEditedProducts(prev => {
                    const newMap = new Map(prev);
                    newMap.delete(productId);
                    return newMap;
                });
                await loadProducts();
            } else {
                setSuccess('Nenhuma alteração detectada para este produto.');
            }
        } catch (err: any) {
            setError(err.message || 'Erro ao salvar alterações');
        } finally {
            setSaving(false);
            setTimeout(() => setSuccess(''), 3000);
        }
    };

    const handleBackup = async () => {
        setLoading(true);
        try {
            // Fetch all products for backup (ensure we get everything)
            const allProducts = await inventoryService.getAllProducts(10000); // High limit to get all
            backupService.exportProductsToCSV(allProducts);
            setSuccess('Backup gerado com sucesso!');
        } catch (err) {
            setError('Erro ao gerar backup');
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    // Inventory Handlers
    const handleStartInventory = async () => {
        if (inventoryItems.length > 0) {
            if (!window.confirm('Existe um inventário em andamento. Iniciar um novo irá descartar as alterações atuais. Deseja continuar?')) {
                return;
            }
        }

        setLoading(true);
        try {
            // Fetch all products for specific inventory snapshot
            const allProducts = await inventoryService.getAllProducts(10000);

            const items: InventoryItem[] = allProducts.map(p => ({
                product: p,
                original: { ce: p.stock_ce, sc: p.stock_sc, sp: p.stock_sp },
                current: { ce: p.stock_ce, sc: p.stock_sc, sp: p.stock_sp },
                diff: { ce: 0, sc: 0, sp: 0 }
            }));

            setInventoryItems(items);
            setActiveTab('inventory');
            setSuccess('Cópia do estoque gerada com sucesso! Manipule os valores abaixo sem afetar o estoque principal.');
        } catch (err) {
            setError('Erro ao gerar cópia do estoque');
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleInventoryChange = (productId: string, branch: 'ce' | 'sc' | 'sp', value: string) => {
        const newValue = parseInt(value);
        if (isNaN(newValue) || newValue < 0) return;

        setInventoryItems(prev => prev.map(item => {
            if (item.product.id !== productId) return item;

            const current = { ...item.current, [branch]: newValue };
            const diff = {
                ce: current.ce - item.original.ce,
                sc: current.sc - item.original.sc,
                sp: current.sp - item.original.sp
            };

            return { ...item, current, diff };
        }));
    };

    const handleApplyInventory = async () => {
        if (!window.confirm('Atenção: Isso irá sobscrever o estoque oficial com os valores deste inventário. Deseja aplicar as alterações?')) {
            return;
        }

        setSaving(true);
        try {
            // Filter only items that have changes
            const changedItems = inventoryItems.filter(item =>
                item.diff.ce !== 0 || item.diff.sc !== 0 || item.diff.sp !== 0
            );

            if (changedItems.length === 0) {
                setSuccess('Nenhuma alteração detectada para aplicar.');
                return;
            }

            for (const item of changedItems) {
                // Adjust stock based on the difference
                await inventoryService.adjustStock(item.product.id, item.diff);
            }

            setSuccess(`${changedItems.length} produtos atualizados com base no inventário!`);
            setInventoryItems([]); // Clear inventory session
            await loadProducts(); // Reload main list
            setActiveTab('stock');
        } catch (err: any) {
            setError(err.message || 'Erro ao aplicar inventário');
        } finally {
            setSaving(false);
        }
    };

    const getFilteredInventory = () => {
        if (!inventorySearch.trim()) return inventoryItems;
        const query = inventorySearch.toLowerCase();
        return inventoryItems.filter(item =>
            item.product.name.toLowerCase().includes(query) ||
            item.product.id.toLowerCase().includes(query) ||
            (item.product.brand && item.product.brand.toLowerCase().includes(query))
        );
    };

    // Reporting Handlers
    const toggleProductSelection = (productId: string) => {
        const newSelected = new Set(selectedProducts);
        if (newSelected.has(productId)) {
            newSelected.delete(productId);
        } else {
            newSelected.add(productId);
        }
        setSelectedProducts(newSelected);
    };

    const isAllVisibleSelected = displayedProducts.length > 0 && displayedProducts.every(p => selectedProducts.has(p.id));

    const toggleSelectAll = () => {
        const newSelected = new Set(selectedProducts);
        if (isAllVisibleSelected) {
            displayedProducts.forEach(p => newSelected.delete(p.id));
        } else {
            displayedProducts.forEach(p => newSelected.add(p.id));
        }
        setSelectedProducts(newSelected);
    };

    const handleCSV = (branch?: 'ce' | 'sc' | 'sp') => {
        if (selectedProducts.size === 0) {
            setError('Selecione pelo menos um produto para baixar o CSV');
            return;
        }

        const productsToExport = Array.from(selectedProducts)
            .map(id => productCache.get(id))
            .filter((p): p is Product => p !== undefined)
            .filter(p => {
                const totalStock = (p.stock_ce || 0) + (p.stock_sc || 0) + (p.stock_sp || 0);
                if (stockFilter === 'zero' && totalStock !== 0) return false;
                if (stockFilter === 'non-zero' && totalStock === 0) return false;
                return true;
            })
            .filter(p => {
                if (!branch) return true;
                return (p[`stock_${branch}` as keyof Product] as number) > 0;
            });

        if (productsToExport.length === 0) {
            setError(branch
                ? `Nenhum dos produtos selecionados possui estoque na filial ${branch.toUpperCase()}`
                : 'Nenhum produto encontrado para exportar'
            );
            return;
        }

        const headers = branch
            ? ['Código', 'Produto', 'Marca', `Estoque ${branch.toUpperCase()}`, 'Observações']
            : ['Código', 'Produto', 'Marca', 'Estoque CE', 'Estoque SC', 'Estoque SP', 'Total', 'Observações'];

        const csvContent = [
            headers.join(';'),
            ...productsToExport.map(p => {
                const baseInfo = [
                    p.id,
                    `"${p.name.replace(/"/g, '""')}"`,
                    `"${(p.brand || '').replace(/"/g, '""')}"`
                ];

                if (branch) {
                    baseInfo.push(String(p[`stock_${branch}` as keyof Product] ?? 0));
                } else {
                    baseInfo.push(
                        String(p.stock_ce ?? 0),
                        String(p.stock_sc ?? 0),
                        String(p.stock_sp ?? 0),
                        String((p.stock_ce || 0) + (p.stock_sc || 0) + (p.stock_sp || 0))
                    );
                }

                baseInfo.push(`"${(p.observations || '').replace(/"/g, '""')}"`);
                return baseInfo.join(';');
            })
        ].join('\n');

        const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);

        const date = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
        const filename = branch
            ? `relatorio_estoque_${branch.toLowerCase()}_${date}.csv`
            : `relatorio_estoque_geral_${date}.csv`;

        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handlePrint = () => {
        if (selectedProducts.size === 0) {
            setError('Selecione pelo menos um produto para imprimir');
            return;
        }

        // Use cache to get all selected products, even if not currently visible
        const productsToPrint = Array.from(selectedProducts)
            .map(id => productCache.get(id))
            .filter((p): p is Product => p !== undefined)
            .filter(p => {
                const totalStock = (p.stock_ce || 0) + (p.stock_sc || 0) + (p.stock_sp || 0);
                if (stockFilter === 'zero' && totalStock !== 0) return false;
                if (stockFilter === 'non-zero' && totalStock === 0) return false;
                return true;
            });

        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            setError('Permita pop-ups para imprimir');
            return;
        }

        const date = new Date().toLocaleDateString('pt-BR');

        printWindow.document.write(`
            <html>
                <head>
                    <title>Relatório de Estoque - ${date}</title>
                    <style>
                        body { font-family: Arial, sans-serif; padding: 20px; }
                        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                        th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
                        th { background-color: #f2f2f2; }
                        .header { margin-bottom: 20px; border-bottom: 2px solid #333; padding-bottom: 10px; }
                        .total { margin-top: 20px; font-weight: bold; text-align: right; }
                        @media print {
                            body { -webkit-print-color-adjust: exact; }
                        }
                    </style>
                </head>
                <body>
                    <div class="header">
                        <h1>Relatório de Estoque</h1>
                        <p>Data: ${date}</p>
                        <p>Total de itens: ${productsToPrint.length}</p>
                    </div>
                    <table>
                        <thead>
                            <tr>
                                <th>Código</th>
                                <th>Produto</th>
                                <th>Marca</th>
                                <th style="text-align: center">Estoque CE</th>
                                <th style="text-align: center">Estoque SC</th>
                                <th style="text-align: center">Estoque SP</th>
                                <th style="text-align: center">Total</th>
                                <th>Observações</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${productsToPrint.map(p => `
                                <tr>
                                    <td>${p.id}</td>
                                    <td>${p.name}</td>
                                    <td>${p.brand}</td>
                                    <td style="text-align: center">${p.stock_ce}</td>
                                    <td style="text-align: center">${p.stock_sc}</td>
                                    <td style="text-align: center">${p.stock_sp}</td>
                                    <td style="text-align: center"><strong>${(p.stock_ce || 0) + (p.stock_sc || 0) + (p.stock_sp || 0)}</strong></td>
                                    <td>${p.observations || ''}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                    <div class="total">
                        Gerado por StockVision
                    </div>
                    <script>
                        window.onload = function() { window.print(); }
                    </script>
                </body>
            </html>
        `);
        printWindow.document.close();
    };

    const handlePrintInventoryBranchReport = (branch: 'ce' | 'sc' | 'sp') => {
        if (inventoryItems.length === 0) {
            setError('Inicie um inventário para gerar o relatório');
            return;
        }

        const filteredItems = inventoryItems.filter(item =>
            // Optional: only show items that have either original or current stock in this branch
            item.original[branch] > 0 || item.current[branch] > 0 || item.diff[branch] !== 0
        );

        if (filteredItems.length === 0) {
            setError(`Não há itens com movimentação ou estoque na filial ${branch.toUpperCase()}`);
            return;
        }

        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            setError('Permita pop-ups para imprimir');
            return;
        }

        const date = new Date().toLocaleDateString('pt-BR');
        const branchName = branch.toUpperCase();

        printWindow.document.write(`
            <html>
                <head>
                    <title>Relatório Inventário ${branchName} - ${date}</title>
                    <style>
                        body { font-family: Arial, sans-serif; padding: 20px; color: #1e293b; }
                        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                        th, td { border: 1px solid #e2e8f0; padding: 10px 8px; text-align: left; }
                        th { background-color: #f8fafc; font-size: 12px; text-transform: uppercase; color: #64748b; }
                        .header { margin-bottom: 20px; border-bottom: 3px solid #7c3aed; padding-bottom: 15px; }
                        .header h1 { margin: 0; color: #1e293b; font-size: 24px; }
                        .header p { margin: 5px 0 0; color: #64748b; }
                        .diff-pos { color: #059669; font-weight: bold; }
                        .diff-neg { color: #dc2626; font-weight: bold; }
                        .val { text-align: center; }
                        .footer { margin-top: 30px; font-size: 10px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 10px; }
                        @media print {
                            body { -webkit-print-color-adjust: exact; }
                            th { background-color: #f8fafc !important; }
                        }
                    </style>
                </head>
                <body>
                    <div class="header">
                        <h1>Relatório de Inventário - Filial ${branchName}</h1>
                        <p>Data de emissão: ${date} | Itens processados: ${filteredItems.length}</p>
                    </div>
                    <table>
                        <thead>
                            <tr>
                                <th>Código</th>
                                <th>Produto / Marca</th>
                                <th class="val">Estoque Original</th>
                                <th class="val">Contagem (Inventário)</th>
                                <th class="val">Diferença</th>
                                <th>Observações</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filteredItems.map(item => `
                                <tr>
                                    <td style="font-family: monospace;">${item.product.id}</td>
                                    <td>
                                        <div style="font-weight: bold;">${item.product.name}</div>
                                        <div style="font-size: 10px; color: #64748b;">${item.product.brand || 'Sem Marca'}</div>
                                    </td>
                                    <td class="val">${item.original[branch]}</td>
                                    <td class="val" style="background-color: #f5f3ff;"><strong>${item.current[branch]}</strong></td>
                                    <td class="val">
                                        <span class="${item.diff[branch] > 0 ? 'diff-pos' : item.diff[branch] < 0 ? 'diff-neg' : ''}">
                                            ${item.diff[branch] > 0 ? '+' : ''}${item.diff[branch]}
                                        </span>
                                    </td>
                                    <td style="font-size: 11px;">${item.product.observations || ''}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                    <div class="footer">
                        StockVision - Sistema de Gestão de Estoque | Documento gerado em ${new Date().toLocaleString('pt-BR')}
                    </div>
                    <script>
                        window.onload = function() { window.print(); }
                    </script>
                </body>
            </html>
        `);
        printWindow.document.close();
    };

    const handleDownloadInventoryCSV = (branch?: 'ce' | 'sc' | 'sp') => {
        if (inventoryItems.length === 0) {
            setError('Inicie um inventário para baixar o CSV');
            return;
        }

        const filteredItems = branch
            ? inventoryItems.filter(item => item.original[branch] > 0 || item.current[branch] > 0 || item.diff[branch] !== 0)
            : inventoryItems;

        if (filteredItems.length === 0) {
            setError(`Não há itens com movimentação ou estoque na filial ${branch?.toUpperCase()} para exportar`);
            return;
        }

        const headers = branch
            ? ['Código', 'Produto', 'Marca', `Original ${branch.toUpperCase()}`, `Contagem ${branch.toUpperCase()}`, `Diferença ${branch.toUpperCase()}`]
            : ['Código', 'Produto', 'Marca', 'Original CE', 'Original SC', 'Original SP', 'Contagem CE', 'Contagem SC', 'Contagem SP', 'Diff CE', 'Diff SC', 'Diff SP'];

        const csvRows = [
            headers.join(';'),
            ...filteredItems.map(item => {
                const baseInfo = [
                    item.product.id,
                    `"${item.product.name.replace(/"/g, '""')}"`,
                    `"${(item.product.brand || '').replace(/"/g, '""')}"`
                ];

                if (branch) {
                    baseInfo.push(
                        String(item.original[branch]),
                        String(item.current[branch]),
                        String(item.diff[branch])
                    );
                } else {
                    baseInfo.push(
                        String(item.original.ce),
                        String(item.original.sc),
                        String(item.original.sp),
                        String(item.current.ce),
                        String(item.current.sc),
                        String(item.current.sp),
                        String(item.diff.ce),
                        String(item.diff.sc),
                        String(item.diff.sp)
                    );
                }
                return baseInfo.join(';');
            })
        ];

        const csvContent = csvRows.join('\n');
        const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');

        const date = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
        const filename = branch
            ? `inventario_${branch.toLowerCase()}_${date}.csv`
            : `inventario_completo_${date}.csv`;

        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleEmail = () => {
        if (selectedProducts.size === 0) {
            setError('Selecione pelo menos um produto para enviar');
            return;
        }

        // Use cache to get all selected products, even if not currently visible
        const productsToSend = Array.from(selectedProducts)
            .map(id => productCache.get(id))
            .filter((p): p is Product => p !== undefined)
            .filter(p => {
                const totalStock = (p.stock_ce || 0) + (p.stock_sc || 0) + (p.stock_sp || 0);
                if (stockFilter === 'zero' && totalStock !== 0) return false;
                if (stockFilter === 'non-zero' && totalStock === 0) return false;
                return true;
            });

        const date = new Date().toLocaleDateString('pt-BR');

        let body = `Relatório de Estoque - ${date}\n\n`;
        body += `Total de itens: ${productsToSend.length}\n\n`;

        productsToSend.forEach(p => {
            body += `[${p.id}] ${p.name} (${p.brand})\n`;
            body += `Estoque: CE: ${p.stock_ce} | SC: ${p.stock_sc} | SP: ${p.stock_sp} | TOTAL: ${(p.stock_ce || 0) + (p.stock_sc || 0) + (p.stock_sp || 0)}\n`;
            if (p.observations) body += `Obs: ${p.observations}\n`;
            body += '----------------------------------------\n';
        });

        const subject = encodeURIComponent(`Relatório de Estoque - ${date}`);
        const mailtoLink = `mailto:?subject=${subject}&body=${encodeURIComponent(body)}`;

        window.location.href = mailtoLink;
    };

    const handleUpdateBrand = async () => {
        if (selectedProducts.size === 0) {
            setError('Selecione pelo menos um produto');
            return;
        }

        if (!selectedBrand.trim()) {
            setError('Digite uma marca para aplicar');
            return;
        }

        setUpdatingBrand(true);
        setError('');
        setSuccess('');

        try {
            const productIds = Array.from(selectedProducts);
            await inventoryService.updateProductsBrand(productIds, selectedBrand.trim(), selectedBrandLogo.trim() || undefined);

            setSuccess(`${selectedProducts.size} produto(s) atualizado(s) com a marca "${selectedBrand}"!`);
            setSelectedProducts(new Set());
            setSelectedBrand('');
            setSelectedBrandLogo('');

            // Reload to show updated data
            await loadProducts();
        } catch (err: any) {
            setError(err.message || 'Erro ao atualizar marcas');
        } finally {
            setUpdatingBrand(false);
        }
    };

    const handleSelectByBrand = async () => {
        if (selectedReportBrands.length === 0) return;

        setSelectingByBrand(true);
        try {
            const brandProducts = await inventoryService.getProductsByBrands(selectedReportBrands);
            const newSelected = new Set(selectedProducts);

            brandProducts.forEach(p => {
                newSelected.add(p.id);
                // Also update cache since we'll likely need these for the report
                setProductCache(prev => new Map(prev).set(p.id, p));
            });

            setSelectedProducts(newSelected);
            setSuccess(`${brandProducts.length} produtos de ${selectedReportBrands.length} marcas selecionados!`);
            setSelectedReportBrands([]);

            // Auto-clear success message
            setTimeout(() => setSuccess(''), 3000);
        } catch (err) {
            setError('Erro ao selecionar produtos das marcas');
        } finally {
            setSelectingByBrand(false);
        }
    };

    const toggleReportBrand = (brand: string) => {
        setSelectedReportBrands(prev =>
            prev.includes(brand)
                ? prev.filter(b => b !== brand)
                : [...prev, brand]
        );
    };

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-900 p-6 transition-colors">
            <div className="max-w-7xl mx-auto">
                <div className="mb-6">
                    <div className="flex items-center gap-3 mb-2">
                        <Wrench className="w-8 h-8 text-brand-600 dark:text-brand-500" />
                        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Manutenção de Estoque</h1>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex gap-4 mb-6 border-b border-slate-200 dark:border-slate-700 overflow-x-auto">
                    <button
                        onClick={() => setActiveTab('stock')}
                        className={`pb-3 px-2 flex items-center gap-2 font-medium transition-colors relative whitespace-nowrap ${activeTab === 'stock'
                            ? 'text-brand-600 dark:text-brand-400'
                            : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                    >
                        <LayoutGrid className="w-5 h-5" />
                        Ajuste de Estoque
                        {activeTab === 'stock' && (
                            <div className="absolute bottom-0 left-0 w-full h-0.5 bg-brand-600 dark:bg-brand-500 rounded-t-full" />
                        )}
                    </button>
                    <button
                        onClick={() => setActiveTab('inventory')}
                        className={`pb-3 px-2 flex items-center gap-2 font-medium transition-colors relative whitespace-nowrap ${activeTab === 'inventory'
                            ? 'text-brand-600 dark:text-brand-400'
                            : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                    >
                        <ClipboardList className="w-5 h-5" />
                        Inventário
                        {activeTab === 'inventory' && (
                            <div className="absolute bottom-0 left-0 w-full h-0.5 bg-brand-600 dark:bg-brand-500 rounded-t-full" />
                        )}
                    </button>
                    <button
                        onClick={() => setActiveTab('report')}
                        className={`pb-3 px-2 flex items-center gap-2 font-medium transition-colors relative whitespace-nowrap ${activeTab === 'report'
                            ? 'text-brand-600 dark:text-brand-400'
                            : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                    >
                        <List className="w-5 h-5" />
                        Relatórios
                        {activeTab === 'report' && (
                            <div className="absolute bottom-0 left-0 w-full h-0.5 bg-brand-600 dark:bg-brand-500 rounded-t-full" />
                        )}
                    </button>
                    <button
                        onClick={() => setActiveTab('brand')}
                        className={`pb-3 px-2 flex items-center gap-2 font-medium transition-colors relative whitespace-nowrap ${activeTab === 'brand'
                            ? 'text-brand-600 dark:text-brand-400'
                            : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                    >
                        <Tag className="w-5 h-5" />
                        Gestão de Marcas
                        {activeTab === 'brand' && (
                            <div className="absolute bottom-0 left-0 w-full h-0.5 bg-brand-600 dark:bg-brand-500 rounded-t-full" />
                        )}
                    </button>
                    <button
                        onClick={() => setActiveTab('giro')}
                        className={`pb-3 px-2 flex items-center gap-2 font-medium transition-colors relative whitespace-nowrap ${activeTab === 'giro'
                            ? 'text-brand-600 dark:text-brand-400'
                            : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                            }`}
                    >
                        <TrendingUp className="w-5 h-5" />
                        Giro por NF-e
                        {activeTab === 'giro' && (
                            <div className="absolute bottom-0 left-0 w-full h-0.5 bg-brand-600 dark:bg-brand-500 rounded-t-full" />
                        )}
                    </button>
                </div>

                {activeTab === 'giro' ? <GiroNfeReport /> : (<>
                {/* Success/Error Messages */}
                {success && (
                    <div className="mb-6 p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl text-green-700 dark:text-green-400 flex items-center transition-colors">
                        <Save className="w-5 h-5 mr-2" /> {success}
                    </div>
                )}
                {error && (
                    <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl text-red-700 dark:text-red-400 flex items-center transition-colors">
                        <AlertCircle className="w-5 h-5 mr-2" /> {error}
                    </div>
                )}

                {/* Search Bar */}
                {activeTab !== 'inventory' ? (
                    <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 p-6 mb-6 transition-colors">
                        <div className="flex gap-3">
                            <div className="flex-1 relative">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                                    placeholder="Buscar por código ou nome do produto..."
                                    className="w-full pl-12 pr-4 py-3 border border-slate-300 dark:border-slate-600 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent dark:bg-slate-700 dark:text-white dark:placeholder-slate-400 transition-colors"
                                />
                            </div>
                            <button
                                onClick={handleSearch}
                                className="px-6 py-3 bg-brand-600 text-white rounded-xl hover:bg-brand-700 transition-colors font-semibold"
                            >
                                Buscar
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 p-6 mb-6 transition-colors border-l-4 border-l-blue-500">
                        <div className="flex gap-3 items-center mb-4">
                            <ClipboardList className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                            <div>
                                <h3 className="font-bold text-slate-900 dark:text-white">Modo Inventário</h3>
                                <p className="text-sm text-slate-500">Manipule os valores abaixo. Os dados são independentes do estoque principal até serem aplicados.</p>
                            </div>
                        </div>
                        {inventoryItems.length > 0 && (
                            <div className="flex gap-3">
                                <div className="flex-1 relative">
                                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                                    <input
                                        type="text"
                                        value={inventorySearch}
                                        onChange={(e) => setInventorySearch(e.target.value)}
                                        placeholder="Filtrar inventário por código ou nome..."
                                        className="w-full pl-12 pr-4 py-3 border border-slate-300 dark:border-slate-600 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent dark:bg-slate-700 dark:text-white dark:placeholder-slate-400 transition-colors"
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Actions Bar */}
                <div className="flex justify-between items-center mb-6">
                    {activeTab === 'stock' ? (
                        <>
                            <button
                                onClick={handleBackup}
                                disabled={loading}
                                className="px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 flex items-center gap-2"
                                title="Exportar todos os produtos para CSV"
                            >
                                <Download className="w-5 h-5" />
                                Backup de Produtos
                            </button>

                            {editedProducts.size > 0 && (
                                <button
                                    onClick={handleSave}
                                    disabled={saving}
                                    className="px-6 py-3 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-semibold flex items-center gap-2"
                                >
                                    {saving ? (
                                        <>
                                            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                            Salvando...
                                        </>
                                    ) : (
                                        <>
                                            <Save className="w-5 h-5" />
                                            Salvar Alterações ({editedProducts.size})
                                        </>
                                    )}
                                </button>
                            )}
                        </>
                    ) : activeTab === 'inventory' ? (
                        <div className="flex gap-3 w-full items-center flex-wrap">
                            <button
                                onClick={handleStartInventory}
                                disabled={loading}
                                className="mr-auto px-6 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 font-semibold flex items-center gap-2"
                            >
                                <RotateCcw className="w-5 h-5" />
                                {inventoryItems.length === 0 ? 'Iniciar Inventário (Copiar Estoque)' : 'Reiniciar Cópia'}
                            </button>

                            {inventoryItems.length > 0 && (
                                <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm mr-2">
                                    <div className="flex items-center gap-1 border-r border-slate-200 dark:border-slate-700 pr-2">
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2 flex items-center gap-1">
                                            <Printer className="w-3 h-3" /> Imprimir:
                                        </span>
                                        <div className="flex gap-1">
                                            {(['ce', 'sc', 'sp'] as const).map(branch => (
                                                <button
                                                    key={branch}
                                                    onClick={() => handlePrintInventoryBranchReport(branch)}
                                                    className="px-3 py-1.5 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-brand-50 hover:text-brand-600 hover:border-brand-200 transition-colors uppercase"
                                                >
                                                    {branch}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1 pl-1">
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2 flex items-center gap-1">
                                            <Download className="w-3 h-3" /> CSV:
                                        </span>
                                        <div className="flex gap-1">
                                            <button
                                                onClick={() => handleDownloadInventoryCSV()}
                                                className="px-3 py-1.5 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-green-50 hover:text-green-600 hover:border-green-200 transition-colors"
                                                title="Baixar Inventário Completo"
                                            >
                                                Geral
                                            </button>
                                            {(['ce', 'sc', 'sp'] as const).map(branch => (
                                                <button
                                                    key={branch}
                                                    onClick={() => handleDownloadInventoryCSV(branch)}
                                                    className="px-3 py-1.5 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-green-50 hover:text-green-600 hover:border-green-200 transition-colors uppercase"
                                                >
                                                    {branch}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {inventoryItems.length > 0 && (
                                <button
                                    onClick={handleApplyInventory}
                                    disabled={saving}
                                    className="px-6 py-3 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-colors disabled:opacity-50 font-semibold flex items-center gap-2"
                                >
                                    {saving ? 'Aplicando...' : 'Aplicar Diferenças'}
                                </button>
                            )}
                        </div>
                    ) : activeTab === 'report' ? (
                        <div className="flex gap-4 w-full flex-wrap items-stretch">
                            {/* Brand Selection Tool */}
                            <div className="flex flex-col gap-2 bg-slate-100 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm min-w-[300px] flex-1 max-w-sm">
                                <div className="flex items-center gap-2 mb-2">
                                    <Tag className="w-4 h-4 text-brand-600" />
                                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Selecionar por Marcas</span>
                                </div>
                                <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-1">
                                    {allBrands.map(brand => (
                                        <button
                                            key={brand}
                                            onClick={() => toggleReportBrand(brand)}
                                            className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${selectedReportBrands.includes(brand)
                                                ? 'bg-brand-600 text-white shadow-sm ring-1 ring-brand-600'
                                                : 'bg-white text-slate-600 border border-slate-200 hover:border-brand-300 dark:bg-slate-700 dark:text-slate-300 dark:border-slate-600'
                                                }`}
                                        >
                                            {brand}
                                        </button>
                                    ))}
                                </div>
                                <button
                                    onClick={handleSelectByBrand}
                                    disabled={selectedReportBrands.length === 0 || selectingByBrand}
                                    className="w-full mt-auto px-4 py-2 bg-brand-600 text-white rounded-lg text-sm font-bold hover:bg-brand-700 transition-colors disabled:opacity-50 shadow-sm"
                                >
                                    {selectingByBrand ? 'Selecionando...' : `Marcar itens de ${selectedReportBrands.length} marcas`}
                                </button>
                            </div>

                            {/* Stock Filter Tool */}
                            <div className="flex flex-col gap-2 bg-slate-100 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm min-w-[280px] flex-1 max-w-sm justify-between">
                                <div>
                                    <div className="flex items-center gap-2 mb-2">
                                        <Layers className="w-4 h-4 text-brand-600" />
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Filtrar por Disponibilidade</span>
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                                        Filtre a tabela e as ações de exportação (imprimir, CSV, e-mail) com base no saldo.
                                    </p>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <button
                                        onClick={() => setStockFilter('all')}
                                        className={`px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${stockFilter === 'all'
                                            ? 'bg-slate-800 text-white shadow-sm dark:bg-slate-700'
                                            : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300 dark:bg-slate-700 dark:text-slate-300 dark:border-slate-600'
                                            }`}
                                    >
                                        Todos
                                    </button>
                                    <button
                                        onClick={() => setStockFilter('non-zero')}
                                        className={`px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${stockFilter === 'non-zero'
                                            ? 'bg-emerald-600 text-white shadow-sm'
                                            : 'bg-white text-slate-600 border border-slate-200 hover:border-emerald-300 hover:text-emerald-600 dark:bg-slate-700 dark:text-slate-300 dark:border-slate-600'
                                            }`}
                                    >
                                        Com Estoque
                                    </button>
                                    <button
                                        onClick={() => setStockFilter('zero')}
                                        className={`px-3 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${stockFilter === 'zero'
                                            ? 'bg-rose-600 text-white shadow-sm'
                                            : 'bg-white text-slate-600 border border-slate-200 hover:border-rose-300 hover:text-rose-600 dark:bg-slate-700 dark:text-slate-300 dark:border-slate-600'
                                            }`}
                                    >
                                        Zerados
                                    </button>
                                </div>
                            </div>

                            <div className="flex items-center text-slate-600 dark:text-slate-400 mr-auto lg:mr-0">
                                <span className="font-semibold">{visibleSelectedCount}</span>
                                <span className="ml-1">produto(s) selecionado(s)</span>
                                {selectedProducts.size !== visibleSelectedCount && (
                                    <span className="ml-2 text-xs text-slate-500" title={`Há ${selectedProducts.size - visibleSelectedCount} itens selecionados em outros filtros`}>
                                        ({selectedProducts.size} no total)
                                    </span>
                                )}
                            </div>

                            <div className="flex gap-2">
                                <button
                                    onClick={handleEmail}
                                    disabled={selectedProducts.size === 0}
                                    className="px-4 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors disabled:opacity-50 flex items-center gap-2"
                                >
                                    <Mail className="w-5 h-5" />
                                    Enviar Email
                                </button>
                                <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-2 flex items-center gap-1">
                                        <Download className="w-3 h-3" /> CSV:
                                    </span>
                                    <div className="flex gap-1">
                                        <button
                                            onClick={() => handleCSV()}
                                            disabled={selectedProducts.size === 0}
                                            className="px-3 py-1.5 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-green-50 hover:text-green-600 hover:border-green-200 transition-colors disabled:opacity-50"
                                            title="Baixar CSV Geral"
                                        >
                                            Geral
                                        </button>
                                        {(['ce', 'sc', 'sp'] as const).map(branch => (
                                            <button
                                                key={branch}
                                                onClick={() => handleCSV(branch)}
                                                disabled={selectedProducts.size === 0}
                                                className="px-3 py-1.5 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-600 hover:bg-green-50 hover:text-green-600 hover:border-green-200 transition-colors uppercase disabled:opacity-50"
                                            >
                                                {branch}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <button
                                    onClick={handlePrint}
                                    disabled={selectedProducts.size === 0}
                                    className="px-4 py-2 bg-brand-600 text-white rounded-xl hover:bg-brand-700 transition-colors disabled:opacity-50 flex items-center gap-2"
                                >
                                    <Printer className="w-5 h-5" />
                                    Imprimir Lista
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="flex gap-3 w-full items-center">
                            <div className="mr-auto flex items-center text-slate-600 dark:text-slate-400">
                                <span className="font-semibold">{selectedProducts.size}</span>
                                <span className="ml-1">produto(s) selecionado(s)</span>
                            </div>

                            <div className="flex gap-2 items-center bg-white dark:bg-slate-800 p-2 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
                                <input
                                    type="text"
                                    value={selectedBrand}
                                    onChange={(e) => setSelectedBrand(e.target.value)}
                                    placeholder="Nome da marca..."
                                    className="px-4 py-2 border border-slate-300 dark:border-slate-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-700 dark:text-white"
                                />
                                <input
                                    type="text"
                                    value={selectedBrandLogo}
                                    onChange={(e) => setSelectedBrandLogo(e.target.value)}
                                    placeholder="URL da Logo (opcional)..."
                                    className="px-4 py-2 border border-slate-300 dark:border-slate-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-700 dark:text-white min-w-[200px]"
                                />
                                <button
                                    onClick={handleUpdateBrand}
                                    disabled={updatingBrand || selectedProducts.size === 0 || !selectedBrand.trim()}
                                    className="px-6 py-2 bg-brand-600 text-white rounded-lg hover:bg-brand-700 transition-colors disabled:opacity-50 font-semibold flex items-center gap-2"
                                >
                                    {updatingBrand ? (
                                        <>
                                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                            Aplicando...
                                        </>
                                    ) : (
                                        <>
                                            <Tag className="w-4 h-4" />
                                            Aplicar Marca
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Products Table */}
                <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden transition-colors">
                    {loading ? (
                        <div className="p-12 text-center">
                            <div className="w-12 h-12 border-4 border-brand-200 dark:border-brand-900 border-t-brand-600 dark:border-t-brand-500 rounded-full animate-spin mx-auto mb-4"></div>
                            <p className="text-slate-600 dark:text-slate-400">Carregando produtos...</p>
                        </div>
                    ) : (activeTab === 'report' ? displayedProducts.length === 0 : products.length === 0) ? (
                        <div className="p-12 text-center">
                            <PackageIcon className="w-16 h-16 text-slate-300 dark:text-slate-600 mx-auto mb-4" />
                            <p className="text-slate-600 dark:text-slate-400">
                                {activeTab === 'report' && stockFilter !== 'all'
                                    ? 'Nenhum produto atende aos filtros de estoque ativos.'
                                    : 'Nenhum produto encontrado'}
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead className="bg-slate-100 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700">
                                    <tr>
                                        {(activeTab === 'report' || activeTab === 'brand') && (
                                            <th className="px-4 py-3 text-center w-12">
                                                <button
                                                    onClick={toggleSelectAll}
                                                    title={isAllVisibleSelected ? "Desmarcar todos" : "Selecionar todos visíveis"}
                                                    className="text-slate-500 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-400"
                                                >
                                                    {isAllVisibleSelected ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5" />}
                                                </button>
                                            </th>
                                        )}
                                        <th className="px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-300">Código</th>
                                        <th className="px-4 py-3">
                                            <div className="text-left font-semibold text-slate-700 dark:text-slate-300">Produto</div>
                                            {activeTab === 'brand' && (
                                                <div className="text-left text-xs text-slate-500 dark:text-slate-400 font-normal">Marca Atual</div>
                                            )}
                                        </th>

                                        {activeTab === 'inventory' ? (
                                            <>
                                                {/* Inventory Columns */}
                                                <th className="px-2 py-3 text-center text-xs font-bold uppercase text-slate-500 bg-slate-50 dark:bg-slate-800">Sistema (CE)</th>
                                                <th className="px-2 py-3 text-center font-bold text-blue-700 bg-blue-50 dark:bg-blue-900/20">Contagem CE</th>
                                                <th className="px-2 py-3 text-center text-xs font-bold uppercase text-slate-500 bg-slate-50 dark:bg-slate-800">Sistema (SC)</th>
                                                <th className="px-2 py-3 text-center font-bold text-blue-700 bg-blue-50 dark:bg-blue-900/20">Contagem SC</th>
                                                <th className="px-2 py-3 text-center text-xs font-bold uppercase text-slate-500 bg-slate-50 dark:bg-slate-800">Sistema (SP)</th>
                                                <th className="px-2 py-3 text-center font-bold text-blue-700 bg-blue-50 dark:bg-blue-900/20">Contagem SP</th>
                                                <th className="px-4 py-3 text-center font-semibold text-slate-700">Diferença</th>
                                            </>
                                        ) : activeTab === 'stock' ? (
                                            <>
                                                <th className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300 bg-green-50 dark:bg-green-900/20">CE Atual</th>
                                                <th className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300 bg-green-50 dark:bg-green-900/20">Ajuste CE</th>
                                                <th className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300 bg-blue-50 dark:bg-blue-900/20">SC Atual</th>
                                                <th className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300 bg-blue-50 dark:bg-blue-900/20">Ajuste SC</th>
                                                <th className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300 bg-red-50 dark:bg-red-900/20">SP Atual</th>
                                                <th className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300 bg-red-50 dark:bg-red-900/20">Ajuste SP</th>
                                                <th className="px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-300 bg-purple-50 dark:bg-purple-900/20">Observações</th>
                                            </>
                                        ) : activeTab === 'report' ? (
                                            <>
                                                <th className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300">Estoque CE</th>
                                                <th className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300">Estoque SC</th>
                                                <th className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300">Estoque SP</th>
                                                <th className="px-4 py-3 text-center font-semibold text-brand-700 dark:text-brand-300 bg-brand-50/50 dark:bg-brand-900/20">Total</th>
                                                <th className="px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-300">Observações</th>
                                            </>
                                        ) : (
                                            <>
                                                <th className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-300">Estoque Total</th>
                                                <th className="px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-300">Observações</th>
                                            </>
                                        )}
                                    </tr>
                                </thead>
                                <tbody>
                                    {activeTab === 'inventory' ? (
                                        // Render Inventory Items
                                        getFilteredInventory().length === 0 ? (
                                            <tr>
                                                <td colSpan={8} className="p-8 text-center text-slate-500">
                                                    {inventoryItems.length === 0
                                                        ? 'Clique em "Iniciar Inventário" para começar.'
                                                        : 'Nenhum item encontrado no filtro.'}
                                                </td>
                                            </tr>
                                        ) : (
                                            getFilteredInventory().map((item) => (
                                                <tr key={item.product.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                                    <td className="px-4 py-3 font-mono text-sm text-slate-600 dark:text-slate-400">{item.product.id}</td>
                                                    <td className="px-4 py-3">
                                                        <div className="font-medium text-slate-900 dark:text-white">{item.product.name}</div>
                                                        <div className="text-xs text-slate-500">{item.product.brand}</div>
                                                    </td>

                                                    {/* CE */}
                                                    <td className="px-2 py-3 text-center text-slate-500 bg-slate-50/50">{item.original.ce}</td>
                                                    <td className="px-2 py-3 text-center bg-blue-50/30">
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={item.current.ce}
                                                            onChange={(e) => handleInventoryChange(item.product.id, 'ce', e.target.value)}
                                                            className={`w-20 px-2 py-1 text-center border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${item.diff.ce !== 0 ? 'border-amber-400 bg-amber-50 text-amber-900 font-bold' : 'border-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:text-white'
                                                                }`}
                                                        />
                                                    </td>

                                                    {/* SC */}
                                                    <td className="px-2 py-3 text-center text-slate-500 bg-slate-50/50">{item.original.sc}</td>
                                                    <td className="px-2 py-3 text-center bg-blue-50/30">
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={item.current.sc}
                                                            onChange={(e) => handleInventoryChange(item.product.id, 'sc', e.target.value)}
                                                            className={`w-20 px-2 py-1 text-center border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${item.diff.sc !== 0 ? 'border-amber-400 bg-amber-50 text-amber-900 font-bold' : 'border-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:text-white'
                                                                }`}
                                                        />
                                                    </td>

                                                    {/* SP */}
                                                    <td className="px-2 py-3 text-center text-slate-500 bg-slate-50/50">{item.original.sp}</td>
                                                    <td className="px-2 py-3 text-center bg-blue-50/30">
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={item.current.sp}
                                                            onChange={(e) => handleInventoryChange(item.product.id, 'sp', e.target.value)}
                                                            className={`w-20 px-2 py-1 text-center border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 ${item.diff.sp !== 0 ? 'border-amber-400 bg-amber-50 text-amber-900 font-bold' : 'border-slate-300 dark:border-slate-600 dark:bg-slate-700 dark:text-white'
                                                                }`}
                                                        />
                                                    </td>

                                                    {/* Difference */}
                                                    <td className="px-4 py-3 text-center">
                                                        {(item.diff.ce + item.diff.sc + item.diff.sp) !== 0 ? (
                                                            <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-bold ${(item.diff.ce + item.diff.sc + item.diff.sp) > 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                                                                }`}>
                                                                {(item.diff.ce + item.diff.sc + item.diff.sp) > 0 ? '+' : ''}
                                                                {item.diff.ce + item.diff.sc + item.diff.sp}
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-400">-</span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))
                                        )
                                    ) : (
                                        displayedProducts.map((product) => {
                                            const edit = getProductEdit(product);
                                            const edited = isEdited(product.id);
                                            const isSelected = selectedProducts.has(product.id);

                                            return (
                                                <tr
                                                    key={product.id}
                                                    className={`border-b border-slate-100 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors ${activeTab === 'stock' && edited ? 'bg-yellow-50 dark:bg-yellow-900/10' : ''
                                                        } ${activeTab === 'report' && isSelected ? 'bg-brand-50 dark:bg-brand-900/20' : ''
                                                        } ${activeTab === 'brand' && isSelected ? 'bg-brand-50 dark:bg-brand-900/20' : ''
                                                        }`}
                                                >
                                                    {(activeTab === 'report' || activeTab === 'brand') && (
                                                        <td className="px-4 py-3 text-center">
                                                            <button
                                                                onClick={() => toggleProductSelection(product.id)}
                                                                className={`transition-colors ${isSelected
                                                                    ? 'text-brand-600 dark:text-brand-400'
                                                                    : 'text-slate-300 hover:text-slate-400 dark:text-slate-600'
                                                                    }`}
                                                            >
                                                                {isSelected ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5" />}
                                                            </button>
                                                        </td>
                                                    )}

                                                    <td className="px-4 py-3 font-mono text-slate-900 dark:text-white">{product.id}</td>
                                                    <td className="px-4 py-3">
                                                        {activeTab === 'stock' ? (
                                                            <div className="flex flex-col gap-2">
                                                                <div className="flex items-center gap-2">
                                                                    <input
                                                                        type="text"
                                                                        value={edit.name}
                                                                        onChange={(e) => handleNameChange(product.id, e.target.value)}
                                                                        className={`flex-1 px-2 py-1 text-sm border rounded focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-700 dark:text-white ${edit.name !== product.name
                                                                            ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-900/20'
                                                                            : 'border-slate-300 dark:border-slate-600'
                                                                            }`}
                                                                        placeholder="Descrição do produto"
                                                                    />
                                                                </div>

                                                                {/* Image Section */}
                                                                <div className="flex items-center gap-3 p-2 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-slate-100 dark:border-slate-800">
                                                                    <div className="relative w-12 h-12 flex-shrink-0 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center">
                                                                        {edit.image_url ? (
                                                                            <img src={edit.image_url} alt="Preview" className="w-full h-full object-contain" />
                                                                        ) : (
                                                                            <ImageIcon className="w-6 h-6 text-slate-300" />
                                                                        )}
                                                                    </div>
                                                                    <div className="flex-1 flex flex-col gap-1">
                                                                        <div className="flex gap-1">
                                                                            <input
                                                                                type="text"
                                                                                value={edit.image_url}
                                                                                onChange={(e) => handleImageChange(product.id, e.target.value)}
                                                                                className={`flex-1 px-2 py-1 text-xs border rounded focus:outline-none focus:ring-1 focus:ring-brand-500 dark:bg-slate-700 dark:text-white ${edit.image_url !== (product.image_url || '')
                                                                                    ? 'border-brand-500 bg-brand-50/50'
                                                                                    : 'border-slate-200 dark:border-slate-600'
                                                                                    }`}
                                                                                placeholder="Cole a URL da imagem aqui..."
                                                                            />
                                                                            <button
                                                                                onClick={() => handleMagicSearch(product.id)}
                                                                                className="p-1 px-2 bg-brand-50 text-brand-600 rounded hover:bg-brand-100 transition-colors"
                                                                                title="Abrir busca inteligente"
                                                                            >
                                                                                <Wand2 className="w-3.5 h-3.5" />
                                                                            </button>
                                                                            {edited && (
                                                                                <button
                                                                                    onClick={() => handleQuickSave(product.id)}
                                                                                    className="p-1 px-2 bg-green-600 text-white rounded hover:bg-green-700 transition-colors shadow-sm"
                                                                                    title="Salvar alterações deste produto"
                                                                                >
                                                                                    <Save className="w-3.5 h-3.5" />
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                        <div className="text-[10px] text-slate-500 flex justify-between items-center mt-1">
                                                                            <span className="font-medium">{product.brand}</span>
                                                                            {edit.image_url && (
                                                                                <button
                                                                                    onClick={() => handleImageChange(product.id, '')}
                                                                                    className="text-red-500 hover:text-red-700 text-[9px] uppercase font-bold"
                                                                                >
                                                                                    Remover
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <div className="flex items-center gap-3">
                                                                    {product.image_url && (
                                                                        <img src={product.image_url} alt="" className="w-10 h-10 object-contain rounded border border-slate-200 dark:border-slate-700 bg-white" />
                                                                    )}
                                                                    <div>
                                                                        <div className="font-medium text-slate-900 dark:text-white">{product.name}</div>
                                                                        {activeTab !== 'brand' && <div className="text-sm text-slate-500">{product.brand}</div>}
                                                                    </div>
                                                                </div>
                                                            </>
                                                        )}
                                                    </td>

                                                    {activeTab === 'stock' ? (
                                                        // Stock Adjustment Columns
                                                        <>
                                                            {/* Ceará */}
                                                            <td className="px-4 py-3 text-center bg-green-50/50 dark:bg-green-900/10">
                                                                <span className="font-semibold text-slate-900 dark:text-white">{product.stock_ce}</span>
                                                            </td>
                                                            <td className="px-4 py-3 bg-green-50/50 dark:bg-green-900/10">
                                                                <input
                                                                    type="number"
                                                                    value={edit.adjustments.ce === 0 ? '' : edit.adjustments.ce}
                                                                    onChange={(e) => handleAdjustmentChange(product.id, 'ce', e.target.value)}
                                                                    placeholder="0"
                                                                    className="w-20 px-2 py-1 border border-slate-300 dark:border-slate-600 rounded text-center focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-700 dark:text-white"
                                                                />
                                                                {edit.adjustments.ce !== 0 && (
                                                                    <div className="text-xs mt-1 font-medium text-green-700">
                                                                        → {calculateNewStock(product.stock_ce, edit.adjustments.ce)}
                                                                    </div>
                                                                )}
                                                            </td>

                                                            {/* Santa Catarina */}
                                                            <td className="px-4 py-3 text-center bg-blue-50/50 dark:bg-blue-900/10">
                                                                <span className="font-semibold text-slate-900 dark:text-white">{product.stock_sc}</span>
                                                            </td>
                                                            <td className="px-4 py-3 bg-blue-50/50 dark:bg-blue-900/10">
                                                                <input
                                                                    type="number"
                                                                    value={edit.adjustments.sc === 0 ? '' : edit.adjustments.sc}
                                                                    onChange={(e) => handleAdjustmentChange(product.id, 'sc', e.target.value)}
                                                                    placeholder="0"
                                                                    className="w-20 px-2 py-1 border border-slate-300 dark:border-slate-600 rounded text-center focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-700 dark:text-white"
                                                                />
                                                                {edit.adjustments.sc !== 0 && (
                                                                    <div className="text-xs mt-1 font-medium text-blue-700">
                                                                        → {calculateNewStock(product.stock_sc, edit.adjustments.sc)}
                                                                    </div>
                                                                )}
                                                            </td>

                                                            {/* São Paulo */}
                                                            <td className="px-4 py-3 text-center bg-red-50/50 dark:bg-red-900/10">
                                                                <span className="font-semibold text-slate-900 dark:text-white">{product.stock_sp}</span>
                                                            </td>
                                                            <td className="px-4 py-3 bg-red-50/50 dark:bg-red-900/10">
                                                                <input
                                                                    type="number"
                                                                    value={edit.adjustments.sp === 0 ? '' : edit.adjustments.sp}
                                                                    onChange={(e) => handleAdjustmentChange(product.id, 'sp', e.target.value)}
                                                                    placeholder="0"
                                                                    className="w-20 px-2 py-1 border border-slate-300 dark:border-slate-600 rounded text-center focus:outline-none focus:ring-2 focus:ring-brand-500 dark:bg-slate-700 dark:text-white"
                                                                />
                                                                {edit.adjustments.sp !== 0 && (
                                                                    <div className="text-xs mt-1 font-medium text-red-700">
                                                                        → {calculateNewStock(product.stock_sp, edit.adjustments.sp)}
                                                                    </div>
                                                                )}
                                                            </td>

                                                            {/* Observations */}
                                                            <td className="px-4 py-3 bg-purple-50/50 dark:bg-purple-900/10">
                                                                <textarea
                                                                    value={edit.observations}
                                                                    onChange={(e) => handleObservationsChange(product.id, e.target.value)}
                                                                    placeholder="Adicionar observação..."
                                                                    maxLength={500}
                                                                    rows={2}
                                                                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none dark:bg-slate-700 dark:text-white dark:placeholder-slate-400"
                                                                />
                                                                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                                                    {edit.observations.length}/500
                                                                </div>
                                                            </td>
                                                        </>
                                                    ) : activeTab === 'report' ? (
                                                        // Report Columns (Read Only)
                                                        <>
                                                            <td className="px-4 py-3 text-center">
                                                                <span className="font-semibold text-slate-900 dark:text-white">{product.stock_ce}</span>
                                                            </td>
                                                            <td className="px-4 py-3 text-center">
                                                                <span className="font-semibold text-slate-900 dark:text-white">{product.stock_sc}</span>
                                                            </td>
                                                            <td className="px-4 py-3 text-center">
                                                                <span className="font-semibold text-slate-900 dark:text-white">{product.stock_sp}</span>
                                                            </td>
                                                            <td className="px-4 py-3 text-center bg-brand-50/50 dark:bg-brand-900/10">
                                                                <span className="font-bold text-brand-600 dark:text-brand-400">{(product.stock_ce || 0) + (product.stock_sc || 0) + (product.stock_sp || 0)}</span>
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400">
                                                                {product.observations || '-'}
                                                            </td>
                                                        </>
                                                    ) : (
                                                        // Brand Management Columns
                                                        <>
                                                            <td className="px-4 py-3 bg-brand-50/30 dark:bg-brand-900/10">
                                                                <div className="flex items-center gap-2">
                                                                    {product.brand_logo ? (
                                                                        <img src={product.brand_logo} alt={product.brand} className="w-8 h-8 object-contain rounded bg-white p-0.5 border border-slate-200 dark:border-slate-700 shadow-sm" />
                                                                    ) : (
                                                                        <Tag className="w-4 h-4 text-brand-500" />
                                                                    )}
                                                                    <span className="font-medium text-slate-900 dark:text-white">{product.brand || <i className="text-slate-400">Sem marca</i>}</span>
                                                                </div>
                                                            </td>
                                                            <td className="px-4 py-3 text-center">
                                                                <span className="font-semibold text-slate-900 dark:text-white">{(product.stock_ce || 0) + (product.stock_sc || 0) + (product.stock_sp || 0)}</span>
                                                            </td>
                                                            <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-400">
                                                                {product.observations || '-'}
                                                            </td>
                                                        </>
                                                    )}
                                                </tr>
                                            );
                                        }))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Info Box */}
                {activeTab === 'stock' ? (
                    <div className="mt-6 p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl transition-colors">
                        <h3 className="font-semibold text-blue-900 dark:text-blue-300 mb-2 flex items-center gap-2">
                            <FileText className="w-5 h-5" />
                            Informações
                        </h3>
                        <ul className="text-sm text-blue-700 dark:text-blue-400 space-y-1">
                            <li>• <strong>Ajuste</strong>: Use valores positivos para adicionar ou negativos para remover estoque</li>
                            <li>• <strong>Observações</strong>: Máximo de 500 caracteres, aparecerão nos cards de produtos</li>
                            <li>• <strong>Destaque</strong>: Linhas editadas ficam amarelas antes de salvar</li>
                            <li>• <strong>Validação</strong>: Estoque não pode ficar negativo</li>
                        </ul>
                    </div>
                ) : activeTab === 'report' ? (
                    <div className="mt-6 p-4 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-xl transition-colors">
                        <h3 className="font-semibold text-purple-900 dark:text-purple-300 mb-2 flex items-center gap-2">
                            <FileText className="w-5 h-5" />
                            Instruções de Relatório
                        </h3>
                        <ul className="text-sm text-purple-700 dark:text-purple-400 space-y-1">
                            <li>• <strong>Seleção</strong>: Marque os produtos que deseja incluir no relatório</li>
                            <li>• <strong>Busca</strong>: Use a barra de busca para filtrar produtos específicos</li>
                            <li>• <strong>Exportação</strong>: Use os botões acima para imprimir ou enviar por email</li>
                        </ul>
                    </div>
                ) : (
                    <div className="mt-6 p-4 bg-brand-50 dark:bg-brand-900/20 border border-brand-200 dark:border-brand-800 rounded-xl transition-colors">
                        <h3 className="font-semibold text-brand-900 dark:text-brand-300 mb-2 flex items-center gap-2">
                            <Tag className="w-5 h-5" />
                            Gestão de Marcas
                        </h3>
                        <ul className="text-sm text-brand-700 dark:text-brand-400 space-y-1">
                            <li>• <strong>Seleção</strong>: Marque os produtos que deseja atualizar a marca</li>
                            <li>• <strong>Aplicação</strong>: Digite o nome da marca no campo acima e clique em "Aplicar Marca"</li>
                            <li>• <strong>Bulk Update</strong>: Todos os itens selecionados receberão a nova marca instantaneamente</li>
                        </ul>
                    </div>
                )}
                </>)}
            </div>
        </div>
    );
};
